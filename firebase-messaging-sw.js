
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');

firebase.initializeApp({
    apiKey: "AIzaSyCklOkABiuxH8yY9cADPlXuOO1JZj3awHg",
    authDomain: "go-play-b0045.firebaseapp.com",
    projectId: "go-play-b0045",
    storageBucket: "go-play-b0045.firebasestorage.app",
    messagingSenderId: "591938897807",
    appId: "1:591938897807:web:da2f07cb923a8faf84adfa",
    measurementId: "G-XFGBGR6PZH"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
    const notificationTitle =
        payload.notification?.title || "GO PLAY";

    const notificationOptions = {
        body: payload.notification?.body || "Você tem uma nova notificação!",
        icon: "/dados.png"
    };

    self.registration.showNotification(
        notificationTitle,
        notificationOptions
    );
});
