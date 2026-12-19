/**
 * The login-code email. Email clients (Gmail, Outlook, phone apps) ignore most modern CSS, so this
 * is a table layout with inline styles only, in the website's palette: forest green, gold, cream.
 * The code is always 6 digits, and no user-supplied text goes into the HTML.
 */

const C = {
  night: '#07130E',
  forest: '#10271F',
  green: '#1D3A2E',
  gold: '#CBA66B',
  goldBright: '#E9CD94',
  cream: '#F4F0E7',
  ink: '#18231D',
  muted: '#5E6B63',
  red: '#B52F35',
};

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function otpEmailSubject(code: string): string {
  return `${code} is your Secret Santa, Sorted login code`;
}

export function otpEmailHtml(code: string, minutesValid: number): string {
  const digits = code
    .split('')
    .map(
      (d) =>
        `<td style="padding:0 4px"><div style="width:44px;height:56px;line-height:56px;border-radius:10px;background:${C.forest};color:${C.goldBright};font-family:${SANS};font-size:28px;font-weight:600;text-align:center">${d}</div></td>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>Your login code</title>
</head>
<body style="margin:0;padding:0;background:${C.night}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Your code is ${code}. It works once and expires in ${minutesValid} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.night};background-image:radial-gradient(120% 80% at 50% 0%, #163528, ${C.night})">
  <tr><td align="center" style="padding:40px 16px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">

      <tr><td align="center" style="padding-bottom:24px;font-family:${SERIF};font-size:22px;color:${C.cream}">
        <span style="font-size:24px">&#127873;</span>&nbsp; Secret Santa, <i style="color:${C.goldBright}">Sorted</i>
      </td></tr>

      <tr><td style="background:${C.cream};border-radius:18px;border-top:4px solid ${C.gold};padding:36px 28px;text-align:center">
        <div style="font-family:${SANS};font-size:12px;letter-spacing:3px;text-transform:uppercase;color:${C.gold};font-weight:bold">Your login code</div>
        <div style="font-family:${SERIF};font-size:26px;color:${C.ink};padding:10px 0 6px">The workshop door is open</div>
        <div style="font-family:${SANS};font-size:15px;line-height:22px;color:${C.muted};padding-bottom:26px">Type this code on the login screen to step inside.</div>

        <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto"><tr>${digits}</tr></table>

        <div style="font-family:${SANS};font-size:13px;color:${C.muted};padding-top:22px">
          &#9203; Expires in <b style="color:${C.ink}">${minutesValid} minutes</b> &nbsp;&middot;&nbsp; works once
        </div>

        <div style="border-top:1px solid #E2DACB;margin:28px 0 0;padding-top:20px;font-family:${SANS};font-size:13px;line-height:20px;color:${C.muted}">
          Didn&rsquo;t try to log in? You can ignore this email &mdash; nobody can get in without the code.<br>
          <span style="color:${C.red}">Never share this code</span>, not even with your Santa.
        </div>
      </td></tr>

      <tr><td align="center" style="padding-top:22px;font-family:${SANS};font-size:12px;line-height:18px;color:#8FA398">
        A little mystery. A lot of Christmas magic. &#10052;
      </td></tr>

    </table>
  </td></tr>
</table>
</body>
</html>`;
}
