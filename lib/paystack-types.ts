// The parts of Paystack API responses we read.
// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace Database {
  export type InitializeResult = { authorization_url: string; access_code: string; reference: string };
  export type TransferChargeResult = {
    status: string;
    account_name: string;
    account_number: string;
    bank?: { name: string; slug: string };
    account_expires_at?: string;
  };
  export type VerifyResult = { id: number; status: string; amount: number; channel: string; reference: string };
}
