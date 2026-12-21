import { getRatingOptions } from '../../utils/maps'
import RatingCalculator from './RatingCalculator'

export default function RatingPage() {
  return <RatingCalculator options={getRatingOptions()} />
}
