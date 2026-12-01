/* PLANTILLA (no se despliega): envío automático de Hojas de parada por correo.
   Esta función NO está exportada en functions/index.js a propósito: así el despliegue actual no cambia.

   Para activarla:
   1. En la carpeta functions:  npm i nodemailer
   2. Define las credenciales de TU servicio de correo (no las pongas en el código):
        firebase functions:secrets:set HP_SMTP_URL      (ej.: smtps://usuario:clave@smtp.tuempresa.com:465)
        firebase functions:secrets:set HP_MAIL_FROM     (ej.: Mantenimiento <mantenimiento@tuempresa.com>)
   3. Copia este contenido al final de functions/index.js (o expórtalo desde allí) y despliega:
        firebase deploy --only functions
   4. En config.js cambia  window.HP_MAIL={mode:'function'}
   Límite: una llamada callable admite ~10 MB; la app rechaza PDF de más de 7 MB (entonces usa "Compartir" o el modo mailto).
   Los destinatarios los define la empresa en Hojas de parada → Destinatarios; la función solo envía a direcciones válidas. */
const {onCall, HttpsError} = require('firebase-functions/v2/https');
const {defineSecret} = require('firebase-functions/params');
const admin = require('firebase-admin');
const nodemailer = require('nodemailer');
const SMTP_URL = defineSecret('HP_SMTP_URL'), MAIL_FROM = defineSecret('HP_MAIL_FROM');
const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

exports.hpSendMail = onCall({secrets: [SMTP_URL, MAIL_FROM], maxInstances: 5}, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Inicia sesión.');
  const p = (await admin.firestore().collection('users').doc(req.auth.uid).get()).data();
  if (!p || p.active === false || !['supervisor', 'admin'].includes(p.role))
    throw new HttpsError('permission-denied', 'Solo supervisores y planners envían hojas de parada.');
  const {to, subject, text, filename, pdf, hojaId} = req.data || {};
  if (!Array.isArray(to) || !to.length || to.length > 20 || !to.every(x => typeof x === 'string' && MAIL_RE.test(x)))
    throw new HttpsError('invalid-argument', 'Destinatarios no válidos.');
  if (typeof pdf !== 'string' || pdf.length > 10e6 || typeof filename !== 'string' || !/^[\w.\-]{1,120}\.pdf$/.test(filename))
    throw new HttpsError('invalid-argument', 'Documento no válido.');
  if (typeof hojaId !== 'string' || !(await admin.firestore().collection('hp_hojas').doc(hojaId).get()).exists)
    throw new HttpsError('failed-precondition', 'La hoja no existe.');
  await nodemailer.createTransport(SMTP_URL.value()).sendMail({
    from: MAIL_FROM.value(), to, subject: String(subject || '').slice(0, 200), text: String(text || '').slice(0, 4000),
    attachments: [{filename, content: Buffer.from(pdf, 'base64'), contentType: 'application/pdf'}]
  });
  return {ok: true};
});
