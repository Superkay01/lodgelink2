import React from "react";
import { useTranslation } from "react-i18next";

export default function LanguageSwitcher() {
  const { i18n } = useTranslation();

  const handleChange = (e) => {
    i18n.changeLanguage(e.target.value);
  };

  return (
    <select
      onChange={handleChange}
      value={i18n.language}
      className="text-sm border rounded px-2 py-1 bg-white text-[#546cdd] focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      <option value="en">English</option>
      <option value="yo">Yorùbá</option>
      <option value="ha">Hausa</option>
      <option value="ig">Igbo</option>
    </select>
  );
}
