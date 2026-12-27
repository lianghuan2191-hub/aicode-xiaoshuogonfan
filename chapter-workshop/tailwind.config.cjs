/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/react/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        mint: {50:'#f3faf5',100:'#e5f3e8',200:'#cfe7d4',500:'#4d8060',700:'#2f6045',900:'#183226'},
        ink: '#23342b'
      },
      boxShadow: {
        glass: '0 18px 60px rgba(39, 82, 56, .10)',
        soft: '0 8px 28px rgba(39, 82, 56, .08)'
      },
      fontFamily: {serif:['Noto Serif SC','Songti SC','serif']}
    }
  },
  plugins: []
};
