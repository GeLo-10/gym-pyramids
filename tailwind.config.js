/** @type {import('tailwindcss').Config} */
export default {
    content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}", "./App.tsx", "./index.tsx"],
    theme: {
        extend: {
            fontFamily: {
                sans: ['Outfit', 'sans-serif'],
                display: ['Cinzel', 'serif'],
                brand: ['Cinzel Decorative', 'serif'],
            },
            colors: {
                gold: { light: '#fde68a', primary: '#f59e0b', dark: '#b45309' }
            }
        },
    },
    plugins: [],
}
