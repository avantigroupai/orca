/** Hosts older than `hostSettingWrites` accept exactly these keys when they report them. */
export const HOST_SETTINGS_WRITABLE_WHEN_REPORTED: ReadonlySet<string> = new Set([
  'branchPrefix',
  'branchPrefixCustom',
  'nestWorkspaces',
  'refreshLocalBaseRefOnWorktreeCreate',
  'localBaseRefSuggestionDismissed',
  'codexShareHistoryAcrossAccounts',
  'deleteChatHistoryWithWorkspace',
  'deleteOrcaChatsWithWorkspace',
  'deleteAgentTranscriptsWithWorkspace',
  'nativeChatAutoContinueAfterUsageLimit',
  'nativeChatIdleStopMinutes',
  'nativeChatInheritShellEnvironment',
  'nativeChatShellEnvironmentVariables',
  'agentDefaultSurface',
  'terminalThemeDark',
  'terminalThemeLight',
  'terminalUseSeparateLightTheme',
  'antigravityGoogleSignIn',
  'antigravityServerAutoUpdateEnabled',
  'providerAccountOrder',
  'nativeChatAutoName'
])
