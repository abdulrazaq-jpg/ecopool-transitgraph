import nodemailer from "nodemailer";

const createEmailError = (message, statusCode = 503) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const getSmtpConfig = () => {
    const host = process.env.SMTP_HOST?.trim();
    const port = Number(process.env.SMTP_PORT?.trim());
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    const from = process.env.EMAIL_FROM?.trim() || user;

    if (!host || !Number.isFinite(port) || port <= 0 || !user || !pass || !from) {
        return null;
    }

    return { host, port, user, pass, from };
};

const createSmtpTransporter = (config) =>
    nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.port === 465,
        ...(config.port !== 465 ? { requireTLS: true } : {}),
        auth: {
            user: config.user,
            pass: config.pass
        }
    });

/**
 * Safely verify SMTP connectivity and authentication without exposing credentials.
 * @returns {Promise<{ configured: boolean, verified: boolean, message: string }>}
 */
export const verifySmtpConnection = async () => {
    const config = getSmtpConfig();

    if (!config) {
        return {
            configured: false,
            verified: false,
            message: "SMTP environment variables are incomplete."
        };
    }

    const transporter = createSmtpTransporter(config);

    try {
        await transporter.verify();
        return {
            configured: true,
            verified: true,
            message: `SMTP connection verified (${config.host}:${config.port}).`
        };
    } catch (error) {
        return {
            configured: true,
            verified: false,
            message: `SMTP verification failed (${error.code || "CONNECTION_ERROR"}).`
        };
    }
};

const isLocalhostUrl = (url) =>
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url);

export const getFrontendBaseUrl = () => {
    const isProduction =
        process.env.NODE_ENV === "production" || process.env.VERCEL === "1";

    const configuredUrls = (process.env.FRONTEND_URL || "")
        .split(",")
        .map((url) => url.trim().replace(/\/+$/, ""))
        .filter(Boolean);

    if (isProduction) {
        const productionUrl = configuredUrls.find((url) => !isLocalhostUrl(url));
        if (!productionUrl) {
            throw createEmailError(
                "Password reset link cannot be generated because FRONTEND_URL is not configured for production.",
                503
            );
        }
        return productionUrl;
    }

    if (configuredUrls.length > 0) {
        return configuredUrls[0];
    }

    return "http://localhost:5173";
};

const escapeHtml = (value) =>
    String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

/**
 * Send a password reset email via configured SMTP transport.
 * Never logs or exposes credentials or raw tokens.
 * @param {{ to: string, fullName?: string, resetUrl: string }} params
 */
export const sendPasswordResetEmail = async ({ to, fullName, resetUrl }) => {
    const config = getSmtpConfig();

    if (!config) {
        throw createEmailError(
            "Password reset email service is currently unavailable. Please try again later.",
            503
        );
    }

    const transporter = createSmtpTransporter(config);

    const safeName = escapeHtml(fullName || "EcoPool Member");
    const safeUrl = escapeHtml(resetUrl);

    const text = [
        `Hi ${fullName || "EcoPool Member"},`,
        "",
        "We received a request to reset the password for your EcoPool account.",
        "Use the link below to set a new password:",
        "",
        resetUrl,
        "",
        "This password reset link will expire in 15 minutes and can only be used once.",
        "",
        "Security Notice: If you did not request a password reset, please ignore this email. Your password will remain unchanged.",
        "",
        "— The EcoPool Team"
    ].join("\n");

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset Your EcoPool Password</title>
</head>
<body style="margin:0;padding:0;background-color:#effcf4;font-family:'Segoe UI',Arial,sans-serif;color:#172033;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.06);">
          <tr>
            <td style="background-color:#00a843;padding:24px 32px;text-align:left;">
              <span style="font-size:24px;font-weight:700;color:#ffffff;letter-spacing:-0.3px;">EcoPool</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#111827;">Reset Your Password</h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;">
                Hi ${safeName},
              </p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#374151;">
                We received a request to reset the password for your EcoPool account. Click the button below to choose a new password.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
                <tr>
                  <td align="center" style="border-radius:9999px;background-color:#00a843;">
                    <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:9999px;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#6b7280;">
                If the button above does not work, copy and paste this link into your browser:
              </p>
              <p style="margin:0 0 24px;font-size:13px;line-height:1.5;word-break:break-all;">
                <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="color:#008b4a;">${safeUrl}</a>
              </p>
              <div style="background-color:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:14px 16px;margin-bottom:20px;">
                <p style="margin:0;font-size:13px;line-height:1.5;color:#166534;">
                  <strong>Expiration Notice:</strong> This reset link is valid for <strong>15 minutes</strong> and can only be used once.
                </p>
              </div>
              <div style="background-color:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:14px 16px;">
                <p style="margin:0;font-size:13px;line-height:1.5;color:#991b1b;">
                  <strong>Security Warning:</strong> If you did not request a password reset, please ignore this email. Your account remains secure and your password will not be changed.
                </p>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#f8fafc;border-top:1px solid #e5e7eb;text-align:center;">
              <p style="margin:0;font-size:12px;color:#6b7280;">
                EcoPool Campus Ride-Sharing · Automated Security Email
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    try {
        await transporter.sendMail({
            from: config.from,
            to,
            subject: "EcoPool – Reset Your Password",
            text,
            html
        });
    } catch (error) {
        console.error("Password reset email delivery failed:", error.code || error.message);
        throw createEmailError(
            "Unable to send password reset email right now. Please try again later.",
            503
        );
    }
};
