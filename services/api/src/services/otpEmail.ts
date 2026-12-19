/**
 * The login-code email, designed to feel like opening a Christmas card.
 *
 * Email apps (Gmail, Outlook, phone mail) ignore most modern CSS and block external images, so
 * everything here is a table layout with inline styles and emoji/text art only. Dark backgrounds are
 * set both as `bgcolor` and in `style`, which keeps Gmail's dark mode from washing the colors out.
 * The code is always 6 digits and no user-supplied text goes into the HTML.
 */

const C = {
  night: '#07130E',
  forest: '#10271F',
  green: '#1D3A2E',
  greenSoft: '#2A4C3C',
  gold: '#CBA66B',
  goldBright: '#E9CD94',
  cream: '#F4F0E7',
  paper: '#FBF8F1',
  ink: '#18231D',
  muted: '#5E6B63',
  red: '#B52F35',
  redDeep: '#7E1D23',
};

const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "Consolas, 'SF Mono', Menlo, monospace";

export function otpEmailSubject(code: string): string {
  return `🎁 ${code} is your key to the Secret Santa workshop`;
}

/** Plain-text version for mail apps that can't show HTML. */
export function otpEmailText(code: string, minutesValid: number): string {
  return [
    `Ho ho ho! 🎅`,
    ``,
    `Your Secret Santa, Sorted login code is:`,
    ``,
    `    ${code.split('').join(' ')}`,
    ``,
    `Type it on the login screen to step inside the workshop.`,
    `It expires in ${minutesValid} minutes and works once.`,
    ``,
    `Didn't ask for this? Ignore it, nobody gets in without the code.`,
    `Never share it, not even with your Santa.`,
    ``,
    `Secret Santa, Sorted`,
    `A little mystery. A lot of Christmas magic.`,
  ].join('\n');
}

/** One digit drawn as a little gift box: a gold lid with a bow, a green box, a gold-bright digit. */
function giftTile(d: string): string {
  return `<td style="padding:0 2px" valign="bottom">
  <table role="presentation" cellpadding="0" cellspacing="0" width="40"><tr>
    <td align="center" style="font-size:13px;line-height:13px;height:14px">&#127872;</td>
  </tr><tr>
    <td bgcolor="${C.gold}" style="background:${C.gold};height:8px;line-height:8px;font-size:0;border-radius:4px 4px 0 0">&nbsp;</td>
  </tr><tr>
    <td bgcolor="${C.forest}" align="center" style="background:${C.forest};height:54px;line-height:54px;border-radius:0 0 9px 9px;border-left:1px solid ${C.greenSoft};border-right:1px solid ${C.greenSoft};border-bottom:3px solid ${C.night};font-family:${SANS};font-size:27px;font-weight:700;color:${C.goldBright}">${d}</td>
  </tr></table>
</td>`;
}

export function otpEmailHtml(code: string, minutesValid: number): string {
  const tiles = code.split('').map(giftTile).join('');
  const snow = (s: string) => `<span style="color:${C.goldBright};opacity:0.55">${s}</span>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Your Secret Santa login code</title>
</head>
<body style="margin:0;padding:0;background:${C.night}" bgcolor="${C.night}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">The workshop door is open. Your code works once and melts away in ${minutesValid} minutes. &#10052;&#65039;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.night}" style="background:${C.night}">
<tr><td align="center" style="padding:28px 12px 36px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:500px">

  <!-- brand -->
  <tr><td align="center" style="padding-bottom:18px;font-family:${SERIF};font-size:20px;color:${C.cream}">
    &#127873;&nbsp; Secret Santa, <i style="color:${C.goldBright}">Sorted</i>
  </td></tr>

  <!-- hero banner: green with a red ribbon and a bow, snow around -->
  <tr><td bgcolor="${C.green}" style="background:${C.green};background-image:linear-gradient(160deg,${C.greenSoft},${C.forest});border-radius:20px 20px 0 0;border-top:4px solid ${C.gold}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr><td align="center" style="padding:18px 16px 0;font-size:13px;letter-spacing:14px;font-family:${SANS}">
        ${snow('&#10052;')}${snow('&#10053;')}${snow('&#10052;')}${snow('&#10053;')}${snow('&#10052;')}
      </td></tr>
      <tr><td align="center" style="padding:8px 0 0">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td bgcolor="${C.red}" style="background:${C.red};width:56px;height:56px;border-radius:50%;text-align:center;font-size:30px;line-height:56px;border:3px solid ${C.goldBright}">&#127877;</td>
        </tr></table>
      </td></tr>
      <tr><td align="center" style="padding:14px 24px 4px;font-family:${SANS};font-size:12px;font-weight:700;letter-spacing:4px;text-transform:uppercase;color:${C.goldBright}">Ho ho ho!</td></tr>
      <tr><td align="center" style="padding:0 24px 22px;font-family:${SERIF};font-size:30px;line-height:36px;color:${C.cream}">The workshop door<br>is open for you</td></tr>
      <tr><td bgcolor="${C.red}" style="background:${C.red};height:10px;line-height:10px;font-size:0;border-top:2px solid ${C.redDeep};border-bottom:2px solid ${C.redDeep}">&nbsp;</td></tr>
    </table>
  </td></tr>

  <!-- card -->
  <tr><td bgcolor="${C.paper}" style="background:${C.paper};border-radius:0 0 20px 20px;padding:30px 16px 28px;text-align:center">
    <div style="font-family:${SANS};font-size:15px;line-height:23px;color:${C.muted};padding:0 0 22px">Unwrap your code and type it on the login screen<br>to step inside. &#10024;</div>

    <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto"><tr>${tiles}</tr></table>

    <div style="padding-top:16px;font-family:${SANS};font-size:12px;color:${C.muted}">
      Copy it: <span style="font-family:${MONO};font-size:15px;font-weight:700;letter-spacing:3px;color:${C.ink};background:#EFE7D6;padding:3px 8px;border-radius:6px">${code}</span>
    </div>

    <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:22px auto 0"><tr>
      <td bgcolor="#F1E6CF" style="background:#F1E6CF;border:1px solid #E3D2AE;border-radius:999px;padding:8px 16px;font-family:${SANS};font-size:13px;color:${C.ink}">
        &#9203; Melts away in <b>${minutesValid} minutes</b> &nbsp;&middot;&nbsp; works <b>once</b>
      </td>
    </tr></table>

    <div style="margin:26px 0 0;padding-top:20px;border-top:1px dashed #DCCDAE;font-family:${SANS};font-size:13px;line-height:20px;color:${C.muted}">
      &#128274; Didn&rsquo;t ask for this? Just ignore it, nobody gets in without the code.<br>
      <b style="color:${C.red}">Never share it</b>, not even with your Santa. &#129323;
    </div>
  </td></tr>

  <!-- footer -->
  <tr><td align="center" style="padding:24px 16px 0;font-family:${SERIF};font-size:15px;font-style:italic;color:${C.goldBright}">A little mystery. A lot of Christmas magic.</td></tr>
  <tr><td align="center" style="padding:8px 16px 0;font-family:${SANS};font-size:11px;line-height:17px;color:#7F958A">
    You&rsquo;re getting this because someone entered this email on Secret Santa, Sorted.<br>&#127876; &#127873; &#10052;&#65039;
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}
