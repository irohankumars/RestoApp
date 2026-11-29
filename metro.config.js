const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const result = context.resolveRequest(context, moduleName, platform);
  if (!context.dev && result.type === 'sourceFile'
    && /[\\/]src[\\/]database[\\/]migrations[\\/]demo-(owner|operations)\.ts$/.test(result.filePath)) {
    return { type: 'empty' };
  }
  return result;
};

module.exports = config;
