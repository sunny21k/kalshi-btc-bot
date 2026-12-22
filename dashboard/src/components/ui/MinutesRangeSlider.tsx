import { NumberRangeSlider } from './NumberRangeSlider';
import type { MinutesRange } from '../../types/sports';

type Props = { value: MinutesRange; maximum: number; onChange: (value: MinutesRange) => void; compact?: boolean };
export function MinutesRangeSlider(props: Props) {
  return <NumberRangeSlider {...props} label="Minutes" unit="min" ariaUnit="minutes" step={.5} available={props.maximum > 0}/>;
}
