import Svg, { G, Path, Rect } from 'react-native-svg';
import { colors } from '../tokens';

export { Icon as LoginIcon } from './Icon';

export function BrandMark({ size = 44 }: { size?: number }) {
  return <Svg accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" width={size} height={size} viewBox="0 0 44 44">
    <Rect width="44" height="44" rx="14" fill={colors.primary} />
    <Path fill={colors.onStrong} d="M22 35C-8 15 15 3 22 15C29 3 52 15 22 35" />
    <Path d="M9 22h8l3-5 4 10 3-5h8" fill="none" stroke={colors.primary} strokeWidth="2.3" />
  </Svg>;
}

export function LoginOverlay() {
  return <Svg accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="none">
    <Path fill={colors.selected} d="M0 0h390v88C265 176 131 55 0 144ZM0 795c138-103 242 39 390-78v127H0Z" />
    <G fill="none" stroke={colors.primary} strokeLinejoin="round">
      <Path opacity=".15" d="M0 155C137 60 278 197 390 99M0 782c138-103 242 39 390-78" />
      <Path opacity=".32" strokeWidth="2" d="M0 70h251l9-15 12 30 9-15h109" />
    </G>
  </Svg>;
}
