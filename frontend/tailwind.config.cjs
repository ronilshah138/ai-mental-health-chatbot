/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Poppins", "system-ui", "sans-serif"],
        serif: ["'Fraunces'", "serif"],
      },
      boxShadow: {
        soft: "0 12px 36px rgba(17, 33, 52, 0.08)",
      },
      colors: {
        ink: "#243451",
        muted: "#5E6F8A",
        border: "rgba(36, 52, 81, 0.14)",
        panel: "#F4F8FF",
        primaryBlue: "#9CBDEB",
        deepBlue: "#2C3E66",
        bronze: "#C7A36A",
        bronzeLight: "#E6D2B0",
        userBubble: "#E4EEFF",
        botBubble: "#FFFFFF",
      },
    },
  },
  plugins: [],
};
