export const MESSAGE_TYPE_PING = 'multi-chat:ping';
export const MESSAGE_TYPE_SEND = 'multi-chat:send';

export interface PingRequest {
  type: typeof MESSAGE_TYPE_PING;
}

export interface SendRequest {
  type: typeof MESSAGE_TYPE_SEND;
  text: string;
}

export type ChatRequest = PingRequest | SendRequest;

export interface ChatResponse {
  ok: boolean;
  error?: string;
}
