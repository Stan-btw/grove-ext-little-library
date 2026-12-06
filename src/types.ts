export interface ToolDef {
  name: string;
  category?: string;
  promptLine: string;
  parameters?: Record<string, unknown>;
  execute: (args: Record<string, unknown>, ctx?: unknown) => Promise<string> | string;
}

export interface BrowserActionContext {
  url: string;
  title?: string;
  notify: (msg: string) => void;
  [key: string]: unknown;
}

export interface BrowserAction {
  id: string;
  label: string;
  [key: string]: unknown;
}

export interface TtsVoiceInfo {
  id: string;
  name: string;
  [key: string]: unknown;
}

export interface VoiceConfig {
  id: string;
  name: string;
  model: string;
  voiceId?: string;
  speed?: number;
  pitch?: number;
  language?: string;
  maxTokens?: number;
  maxPauseMs?: number;
  [key: string]: unknown;
}

export interface GroveAgent {
  id: string;
  name: string;
  [key: string]: unknown;
}
