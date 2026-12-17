
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
    getMessaging,
    getToken,
    onMessage
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js";

const firebaseConfig = {
    apiKey: "AIzaSyCklOkABiuxH8yY9cADPlXuOO1JZj3awHg",
    authDomain: "go-play-b0045.firebaseapp.com",
    projectId: "go-play-b0045",
    storageBucket: "go-play-b0045.firebasestorage.app",
    messagingSenderId: "591938897807",
    appId: "1:591938897807:web:da2f07cb923a8faf84adfa",
    measurementId: "G-XFGBGR6PZH"
};

const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

const vapidKey = "BPIKgzPkhcX4NPkXLLQAZFHOwmUIT160ovrx_kgPs9mwvZF8tPVesFHiokDsLBrmbxkVKLVRvT6OJhX44NKg_Rs";

export async function ativarNotificacoes() {
    const permissao = await Notification.requestPermission();

    if (permissao !== "granted") {
        throw new Error("Permissão para notificações não concedida.");
    }

    const registro = await navigator.serviceWorker.register(
        "/firebase-messaging-sw.js"
    );

    const token = await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: registro
    });

    if (!token) {
        throw new Error("Não foi possível gerar o token.");
    }

    console.log("Token da GO PLAY:", token);
    return token;
}

onMessage(messaging, (payload) => {
    console.log("Notificação recebida:", payload);
});
