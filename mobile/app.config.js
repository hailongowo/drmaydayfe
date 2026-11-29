export default ({ config }) => {
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  const googleServicesFile = process.env.DR_MAYDAY_GOOGLE_SERVICES_FILE;
  return {
    ...config,
    android: { ...config.android, ...(googleServicesFile && { googleServicesFile }) },
    extra: { ...config.extra, ...(projectId && { eas: { ...config.extra?.eas, projectId } }) },
  };
};
