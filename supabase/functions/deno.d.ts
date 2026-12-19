declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

declare module 'npm:imapflow@2.12.4' {
  export const ImapFlow: any;
}

declare module 'npm:mailparser@3.15.4' {
  export const simpleParser: any;
}

declare module 'npm:@supabase/supabase-js@2.119.0' {
  export function createClient(url: string, key: string, options?: any): any;
}

declare module 'npm:nodemailer@6.9.16' {
  const nodemailer: any;
  export default nodemailer;
}

declare module 'npm:*' {
  const mod: any;
  export default mod;
}
