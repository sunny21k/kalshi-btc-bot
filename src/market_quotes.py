"""Pure quote decoding shared by the market room and order-decision evidence."""

import math
from decimal import Decimal, InvalidOperation


def number(value, *, minimum=None, maximum=None):
    try:
        result = Decimal(str(value))
        if not result.is_finite() or minimum is not None and result < minimum or maximum is not None and result > maximum:
            return None
        return float(result) if math.isfinite(float(result)) else None
    except (InvalidOperation, ValueError, TypeError, OverflowError):
        return None


def orderbook_depth(payload, *, depth=12):
    """Kalshi reports bids on each side; opposing bids imply asks at 1 - bid."""
    fp = payload.get('orderbook_fp') or {}
    legacy = payload.get('orderbook') or payload

    def levels(side):
        dollar_key = f'{side}_dollars'
        rows, divisor = (fp[dollar_key], 1) if dollar_key in fp else (legacy.get(side, []), 100)
        merged = {}
        for row in rows or []:
            if isinstance(row, dict):
                price = row.get('price')
                quantity = next((row[key] for key in ('quantity', 'count_fp', 'count', 'size') if key in row), None)
            elif isinstance(row, (list, tuple)) and len(row) >= 2:
                price, quantity = row[:2]
            else:
                continue
            price, quantity = number(price, minimum=0, maximum=divisor), number(quantity, minimum=0)
            if price is not None and quantity is not None and quantity > 0:
                probability = round(price / divisor, 4)
                merged[probability] = merged.get(probability, 0) + quantity
        return [dict(price=price, quantity=quantity) for price, quantity in sorted(merged.items(), reverse=True)]

    yes, no = levels('yes'), levels('no')
    crossed = bool(yes and no and yes[0]['price'] + no[0]['price'] > 1.00000001)
    if crossed:
        yes, no = [], []
    yes_asks = [dict(price=round(1 - row['price'], 4), quantity=row['quantity']) for row in no]
    no_asks = [dict(price=round(1 - row['price'], 4), quantity=row['quantity']) for row in yes]
    quotes = {key: rows[0]['price'] if rows else None for key, rows in
              (('yesBid', yes), ('yesAsk', yes_asks), ('noBid', no), ('noAsk', no_asks))}
    spread = round(quotes['yesAsk'] - quotes['yesBid'], 4) if quotes['yesAsk'] is not None and quotes['yesBid'] is not None else None
    return dict(yesBids=yes[:depth], yesAsks=yes_asks[:depth], noBids=no[:depth], noAsks=no_asks[:depth],
                **quotes, spread=spread, crossed=crossed)


def decision_order_context(orderbook, side, limit_price, observed_at):
    """Describe visible liquidity at decision time, never an execution guarantee."""
    try:
        depth = orderbook_depth(orderbook, depth=None)
        asks = depth['yesAsks' if side == 'YES' else 'noAsks']
        limit = number(limit_price, minimum=0, maximum=1)
        return dict(bookAt=observed_at, bestAsk=asks[0]['price'] if asks else None,
            visibleContractsAtLimit=sum(row['quantity'] for row in asks if row['price'] <= limit + 1e-9) if asks and limit is not None else None)
    except (ValueError, TypeError, AttributeError):
        return {}
