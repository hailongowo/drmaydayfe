const { View } = require('react-native');

function useSharedValue(initial) {
  const sv = {
    value: initial,
    get: () => sv.value,
    set: next => {
      sv.value = typeof next === 'function' ? next(sv.value) : next;
    },
  };
  return sv;
}

function useDerivedValue(updater) {
  const val = updater();
  return { value: val, get: () => val };
}

function useAnimatedStyle(updater) {
  return updater();
}

function useAnimatedProps(updater) {
  return updater();
}

function useAnimatedReaction(_prepare, _react) { }

function withSpring(toValue, _config, cb) {
  if (typeof cb === 'function') cb(true);
  return toValue;
}

function withTiming(toValue, _config, cb) {
  if (typeof cb === 'function') cb(true);
  return toValue;
}

function withRepeat(animation) {
  return animation;
}

const cancelAnimation = () => { };

const Extrapolation = { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' };

const Easing = {
  linear: t => t,
  quad: t => t * t,
  cubic: t => t * t * t,
  sin: t => Math.sin((t * Math.PI) / 2),
  out: fn => fn,
  inOut: fn => fn,
};

function interpolate(value, input, output) {
  if (input.length < 2 || output.length < 2) return output[0] ?? value;
  if (value <= input[0]) return output[0];
  if (value >= input[input.length - 1]) return output[output.length - 1];
  for (let i = 0; i < input.length - 1; i++) {
    if (value >= input[i] && value <= input[i + 1]) {
      const t = (value - input[i]) / (input[i + 1] - input[i]);
      return output[i] + t * (output[i + 1] - output[i]);
    }
  }
  return output[output.length - 1];
}

const Reanimated = {
  View,
  createAnimatedComponent: Component => Component,
  call: () => { },
};

module.exports = {
  __esModule: true,
  default: Reanimated,
  useSharedValue,
  useDerivedValue,
  useAnimatedStyle,
  useAnimatedProps,
  useAnimatedReaction,
  withSpring,
  withTiming,
  withRepeat,
  cancelAnimation,
  Extrapolation,
  Easing,
  interpolate,
};
