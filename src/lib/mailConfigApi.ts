import apiService, { endPointApi } from './subscriptionHttp';

/**
 * Outbound mail settings for this install.
 *
 * Note what is absent: the SMTP password. The server never returns it, because nothing in the
 * browser sends mail — unlike the SolvSutra API key, which the subscription screen genuinely
 * needs because it calls SolvSutra directly. `hasPassword` is all a form needs in order to say
 * "leave blank to keep the current one".
 */
export interface MailConfig {
  configured: boolean;
  /** A saved row WINS over the API's own SMTP_* variables. */
  source: 'database' | 'env';
  host: string;
  port: number;
  secure: boolean;
  user: string;
  fromName: string;
  fromEmail: string;
  hasPassword: boolean;
  lastTestedAt: string | null;
  lastTestTo: string;
  envHost: string;
  envUser: string;
  envDiffers: boolean;
}

export interface MailConfigInput {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  /** Blank keeps the stored password; the form cannot show it, so blank must not mean "clear". */
  pass?: string;
  fromName?: string;
  fromEmail?: string;
}

export const mailConfigApi = {
  get: async (): Promise<MailConfig> => {
    const { data } = await apiService.get<any>(endPointApi.mailConfig);
    return data as MailConfig;
  },
  save: async (input: MailConfigInput): Promise<string> => {
    const res = await apiService.put<any>(endPointApi.mailConfig, input);
    return res?.message || 'Saved';
  },
  /**
   * Send one real message. Saving SMTP settings you cannot try is guesswork: a wrong password is
   * rejected silently at send time, and the first person to find out would be whoever needed a
   * reset code.
   */
  /**
   * The saved password, fetched only when an admin presses reveal.
   *
   * Its own call rather than a field on `get`: that one runs every time the screen opens, and the
   * password has no business riding along in it.
   */
  revealPassword: async (): Promise<string> => {
    const { data } = await apiService.get<any>(endPointApi.mailConfigPassword);
    return (data && data.pass) || '';
  },

  sendTest: async (to: string): Promise<string> => {
    const res = await apiService.post<any>(endPointApi.mailConfigTest, { to });
    return res?.message || 'Sent';
  },
};

export default mailConfigApi;
