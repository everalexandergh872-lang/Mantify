/* ================= CONFIGURACIÓN FIREBASE =================
Pega aquí los datos de tu proyecto (Firebase > Configuración del proyecto > Tus apps > Web).
Mientras tengan "REEMPLAZA_..." la app funciona en MODO LOCAL (sin sincronizar).
*/
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCXyhSDfMJQSbZ1goadk0d-bp7cilAGrsE",
  authDomain: "backlogs-coansa.firebaseapp.com",
  projectId: "backlogs-coansa",
  storageBucket: "backlogs-coansa.firebasestorage.app",
  messagingSenderId: "616983278823",
  appId: "1:616983278823:web:a4f5fc259f723890881e42"
};

/* Pimienta de las contraseñas. NO la cambies: si cambia, ninguna contraseña guardada vuelve a coincidir. */
window.PASS_PEPPER = "ioo8wjq0445ZPlLlIu+frt5w/i0hi5oaCKSftmNy27s=";

/* Envío de hojas de parada por correo.
   mode:'mailto'   → (predeterminado) se descarga el PDF y se abre tu aplicación de correo con los destinatarios y el mensaje.
   mode:'function' → envío automático desde el servidor con la Cloud Function hpSendMail
                     (instrucciones en functions/hp-mail.example.js; hay que desplegarla y configurar tu servicio de correo). */
window.HP_MAIL={mode:'mailto'};
