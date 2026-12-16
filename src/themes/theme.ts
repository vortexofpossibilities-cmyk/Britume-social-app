
// BRITUME — TIER 6
// Royal Blue 3D Claymorphism Design System
// Vortex of Possibilities

export const theme = {
  // Main background
  bg: '#F0F2F5',
  panel: '#FFFFFF',
  panel2: '#F7F8FA',
  panel3: '#E4E6EB',

  // Text
  text: '#1C1E21',
  muted: '#65676B',
  liquidText: '#3E4042',
  textLight: '#FFFFFF',

  // Brand colours
  cyan: '#1877F2',
  blue: '#1877F2',
  blueLight: '#55A8FF',
  blueDark: '#145DBF',
  purple: '#356DCE',
  purpleLight: '#75A9FF',
  gold: '#D9A83E',
  yellow: '#F1C66B',

  // Glass effects
  glass: 'rgba(255, 255, 255, 0.98)',
  glassLight: 'rgba(247, 248, 250, 0.98)',
  glassBorder: '#E4E6EB',

  // Borders and status
  border: '#E4E6EB',
  borderStrong: '#1877F2',
  danger: '#D64545',
  success: '#20B878',
  warning: '#E9A928',

  // Claymorphism surfaces
  clay: '#FFFFFF',
  clayBlue: '#F7F8FA',
  clayPurple: '#E7F3FF',
  clayPressed: '#E4E6EB',

  // Shadows
  shadow: '#DADDE2',
  shadowDark: '#DADDE2',
  shadowLight: '#FFFFFF',

  // Glow effects
  glowBlue: 'rgba(24, 119, 242, 0.12)',
  glowPurple: 'rgba(24, 119, 242, 0.08)',
  glowGold: 'rgba(24, 119, 242, 0.08)',

  // Brand identity
  milky: '#FFFFFF',
  milkySoft: '#F7F8FA',
  oilBlue: '#1877F2',
  oilGrey: '#65676B',
  oilYellow: '#1877F2',
  highlight: '#F1C66B',

  // Tier 6 shared clay styles
  // React Native does not expose true inset shadows consistently across
  // Android and web. These low-elevation dark edges plus neon borders provide
  // a recessed visual treatment without the old raised clay appearance.
  clayShadow: {
    shadowColor: '#02050B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 2,
    elevation: 0,
    borderWidth: 1,
    borderColor: '#E4E6EB',
  },

  clayRaised: {
    shadowColor: '#02050B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 0,
    borderWidth: 1,
    borderColor: '#E4E6EB',
  },

  clayPressedStyle: {
    shadowColor: '#02050B',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 1,
    elevation: 0,
    borderWidth: 1,
    borderColor: '#DADDE2',
  },
};
