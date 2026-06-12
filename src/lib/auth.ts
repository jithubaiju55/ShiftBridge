import { NextAuthOptions, DefaultSession, DefaultUser } from "next-auth";
import { Adapter } from "next-auth/adapters";
import { PutCommand, GetCommand, DeleteCommand, ScanCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { ddbDocClient, TABLE } from "./db";

// Extend NextAuth typings
declare module "next-auth" {
  interface Session {
    user: {
      orgId: string;
      staffId: string;
      isManager: boolean;
    } & DefaultSession["user"];
  }

  interface User extends DefaultUser {
    orgId?: string;
    staffId?: string;
    isManager?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    orgId?: string;
    staffId?: string;
    isManager?: boolean;
  }
}

// Database lookup helper for staff member by email
export async function lookupStaffByEmail(email: string) {
  try {
    const res = await ddbDocClient.send(new ScanCommand({
      TableName: TABLE,
      FilterExpression: "begins_with(SK, :prefix) AND email = :email",
      ExpressionAttributeValues: {
        ":prefix": "STAFF#",
        ":email": email,
      },
    }));

    if (res.Items && res.Items.length > 0) {
      const item = res.Items[0];
      const orgId = item.orgId || item.PK.replace("ORG#", "");
      const staffId = item.staffId || item.SK.replace("STAFF#", "");
      return {
        orgId,
        staffId,
        isManager: item.isManager === true,
      };
    }
  } catch (err) {
    console.error("Error looking up staff member by email:", err);
  }
  return null;
}

// Database lookup helper for staff member by ID (queries GSI)
export async function lookupStaffById(staffId: string) {
  try {
    const res = await ddbDocClient.send(new QueryCommand({
      TableName: TABLE,
      IndexName: "gsi-sk-pk",
      KeyConditionExpression: "SK = :sk",
      ExpressionAttributeValues: {
        ":sk": `STAFF#${staffId}`,
      },
    }));

    if (res.Items && res.Items.length > 0) {
      const item = res.Items[0];
      const orgId = item.orgId || item.PK.replace("ORG#", "");
      return {
        orgId,
        staffId,
        email: item.email,
        isManager: item.isManager === true,
      };
    }
  } catch (err) {
    console.error("Error looking up staff member by ID:", err);
  }
  return null;
}

// Custom lightweight DynamoDB adapter for NextAuth
const ddbAdapter: Adapter = {
  async createUser(user: any) {
    return { ...user, id: user.email };
  },
  async getUser(id: string) {
    return null;
  },
  async getUserByEmail(email: string) {
    const staff = await lookupStaffByEmail(email);
    if (!staff) return null;
    return {
      id: staff.staffId,
      email: email,
      emailVerified: new Date(),
    };
  },
  async getUserByAccount(account: any) {
    return null;
  },
  async updateUser(user: any) {
    return { ...user, id: user.id! };
  },
  async linkAccount(account: any) {
    return account;
  },
  async createVerificationToken(verificationToken: any) {
    const { identifier, token, expires } = verificationToken;
    await ddbDocClient.send(new PutCommand({
      TableName: TABLE,
      Item: {
        PK: "NEXTAUTH#VERIFICATION",
        SK: `TOKEN#${identifier}#${token}`,
        identifier,
        token,
        expires: expires.toISOString(),
      },
    }));
    return verificationToken;
  },
  async useVerificationToken(params: any) {
    const { identifier, token } = params;
    const key = {
      PK: "NEXTAUTH#VERIFICATION",
      SK: `TOKEN#${identifier}#${token}`,
    };
    try {
      const response = await ddbDocClient.send(new GetCommand({
        TableName: TABLE,
        Key: key,
      }));
      if (response.Item) {
        await ddbDocClient.send(new DeleteCommand({
          TableName: TABLE,
          Key: key,
        }));
        return {
          identifier: response.Item.identifier,
          token: response.Item.token,
          expires: new Date(response.Item.expires),
        };
      }
    } catch (e) {
      console.error("Error using verification token:", e);
    }
    return null;
  },
};

export const authOptions: NextAuthOptions = {
  adapter: ddbAdapter,
  session: {
    strategy: "jwt",
  },
  secret: process.env.NEXTAUTH_SECRET,
  pages: {
    signIn: "/auth/signin",
  },
  providers: [
    // Inline custom email provider to bypass nodemailer requirements
    {
      id: "email",
      type: "email",
      name: "Email",
      from: process.env.EMAIL_FROM || "noreply@yourdomain.com",
      maxAge: 24 * 60 * 60,
      server: {},
      options: {},
      sendVerificationRequest: async ({ identifier: email, url }) => {
        const from = process.env.EMAIL_FROM;
        const resendApiKey = process.env.RESEND_API_KEY;

        if (!from || !resendApiKey) {
          throw new Error("Missing EMAIL_FROM or RESEND_API_KEY environment variables.");
        }

        const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Sign in to ShiftBridge</title>
  <style>
    body {
      background-color: #0a0a0b;
      color: #e8e6e0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      padding: 40px;
      margin: 0;
      text-align: center;
    }
    .container {
      background-color: #111113;
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 12px;
      padding: 40px;
      max-width: 480px;
      margin: 0 auto;
      text-align: left;
    }
    .logo {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.03em;
      margin-bottom: 24px;
      color: #e8e6e0;
    }
    .logo span {
      color: #f0c060;
    }
    p {
      color: #8a8880;
      font-size: 15px;
      line-height: 1.6;
      margin-bottom: 32px;
    }
    .button {
      background-color: #f0c060;
      color: #1a1000;
      display: inline-block;
      font-weight: 600;
      font-size: 15px;
      padding: 14px 28px;
      border-radius: 6px;
      text-decoration: none;
      text-align: center;
      transition: background-color 0.2s;
    }
    .button:hover {
      background-color: #e08030;
      color: #ffffff;
    }
    .footer {
      margin-top: 40px;
      font-size: 12px;
      color: #555452;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="logo">Shift<span>Bridge</span></div>
    <p>Please click the button below to sign in to your ShiftBridge account. This link will expire in 24 hours.</p>
    <a href="${url}" class="button" target="_blank">Sign in to ShiftBridge</a>
    <div class="footer">
      If you did not request this email, you can safely ignore it.
    </div>
  </div>
</body>
</html>
`;

        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: email,
            subject: "Sign in to ShiftBridge",
            html,
          }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Failed to send verification email via Resend API: ${errorText}`);
        }
      },
    },
  ],
  callbacks: {
    async signIn({ user }) {
      console.log("[NextAuth] signIn callback triggered for:", user.email);
      if (!user.email) return false;
      const staff = await lookupStaffByEmail(user.email);
      console.log("[NextAuth] signIn roster lookup result:", staff);
      // Deny sign-in if the user is not in the system's STAFF roster
      return !!staff;
    },
    async jwt({ token, user }) {
      console.log("[NextAuth DEBUG] jwt callback - token:", JSON.stringify(token));
      console.log("[NextAuth DEBUG] jwt callback - user:", JSON.stringify(user));
      
      const staffId = user?.id || token.sub;
      console.log("[NextAuth] jwt callback triggered. Staff ID:", staffId);
      
      if (staffId && (!token.orgId || !token.staffId)) {
        const staff = await lookupStaffById(staffId);
        console.log("[NextAuth] jwt staff lookup result by ID:", staff);
        if (staff) {
          token.orgId = staff.orgId;
          token.staffId = staff.staffId;
          token.isManager = staff.isManager;
          token.email = staff.email;
        }
      }
      return token;
    },
    async session({ session, token }) {
      console.log("[NextAuth DEBUG] session callback - token:", JSON.stringify(token));
      console.log("[NextAuth DEBUG] session callback - session before:", JSON.stringify(session));
      if (session.user) {
        session.user.orgId = token.orgId as string;
        session.user.staffId = token.staffId as string;
        session.user.isManager = !!token.isManager;
        // Explicitly set email to make sure it's not lost
        if (token.email) {
          session.user.email = token.email;
        }
      }
      console.log("[NextAuth DEBUG] session callback - session after:", JSON.stringify(session));
      return session;
    },
  },
};

export default authOptions;
