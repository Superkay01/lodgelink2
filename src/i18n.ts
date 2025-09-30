// src/i18n.ts

"use client"; // ✅ Needed because i18next runs on the client in Next.js

import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import HttpApi from "i18next-http-backend";

i18n
  .use(HttpApi)
  .use(initReactI18next)
  .init({
    lng: "en", // default language
    fallbackLng: "en",
    supportedLngs: ["en", "yo", "ha", "ig"],

    backend: {
      // ✅ Make sure translations are inside /public/locales/{lng}/translation.json
      loadPath: "/locales/{{lng}}/translation.json",
    },

    interpolation: {
      escapeValue: false, // ✅ React already escapes content
    },

    react: {
      useSuspense: false, // ✅ Prevents hydration errors in Next.js
    },
  });

export default i18n;
