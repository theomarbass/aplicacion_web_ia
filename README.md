# CodeMentor IA — Asistente Web de Programación con Gemini API y Vercel

Aplicación web desarrollada con **HTML, CSS y JavaScript** en el frontend y una **Serverless Function** en Node.js (`api/chat.js`) conectada a la **Google Gemini API** (`@google/genai`), con soporte opcional de **acceso a internet** mediante *Grounding with Google Search*.

---

## Estructura del proyecto

```text
aplicacion_web_ia/
├── api/
│   └── chat.js            # Función serverless de Vercel (POST /api/chat)
├── lib/
│   └── gemini.js          # Lógica de validación, conexión a Gemini y fuentes web
├── public/
│   ├── index.html         # Interfaz del chat
│   ├── styles.css         # Estilos responsivos
│   └── app.js             # Lógica de cliente y renderizado seguro de código
├── tests/
│   └── gemini.test.js     # Pruebas unitarias con node:test
├── .env.example           # Plantilla de variables de entorno (no subir .env a Git)
├── .gitignore
├── package.json
├── server.js              # Servidor local para pruebas en VS Code
└── vercel.json            # Configuración de despliegue en Vercel
```

---

## 1. Preparación en Visual Studio Code (Local)

1. Abre la carpeta `aplicacion_web_ia` en **Visual Studio Code**.
2. Instala las dependencias ejecutando en la terminal integrada (`Ctrl + ñ` o `Ctrl + ` `):
   ```bash
   npm install
   ```
3. Copia `.env.example` a un nuevo archivo llamado `.env` y coloca tu clave de Gemini:
   - Puedes buscar o crear tu clave en **[Google AI Studio](https://aistudio.google.com/apikey)**.
   ```env
   GEMINI_API_KEY=tu_clave_real_aqui
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
   > **Importante:** nunca subas el archivo `.env` a GitHub ni compartas tu `GEMINI_API_KEY` en el código frontend (`public/`). El archivo `.gitignore` ya protege `.env`.

4. Ejecuta las pruebas unitarias:
   ```bash
   npm test
   ```
5. Inicia el servidor local de pruebas:
   ```bash
   npm start
   ```
   Abre `http://localhost:3000` en tu navegador.

---

## 2. Cómo crear cuenta y desplegar en Vercel

### Opción A: Despliegue desde GitHub (recomendado)
1. Crea una cuenta gratuita en **[Vercel](https://vercel.com)** (puedes registrarte con tu cuenta de GitHub).
2. Sube este proyecto a un repositorio en tu GitHub (asegúrate de que `.env` **no** se suba).
3. En el panel de Vercel haz clic en **Add New... > Project** e importa tu repositorio.
4. Antes de desplegar, abre **Environment Variables** y agrega:
   - **Name:** `GEMINI_API_KEY`
   - **Value:** tu API Key de Google AI Studio
5. Haz clic en **Deploy**. Vercel publicará `public/` como sitio estático y `api/chat.js` como endpoint serverless (`/api/chat`).

### Opción B: Despliegue directo con Vercel CLI
1. Instala la CLI de Vercel:
   ```bash
   npm install -g vercel
   ```
2. Inicia sesión y enlaza el proyecto:
   ```bash
   vercel login
   vercel
   ```
3. Configura la variable de entorno secreta en Vercel:
   ```bash
   vercel env add GEMINI_API_KEY
   ```
4. Despliega a producción:
   ```bash
   vercel --prod
   ```

---

## 3. Documentación oficial y tutoriales de referencia

- **Documentación oficial de Google Gemini API:** [https://ai.google.dev/gemini-api/docs](https://ai.google.dev/gemini-api/docs)
- **Obtener o revisar tu API Key (Google AI Studio):** [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)
- **SDK oficial para JavaScript/Node (`@google/genai`):** [https://www.npmjs.com/package/@google/genai](https://www.npmjs.com/package/@google/genai)
- **Documentación oficial de Vercel (Deployments y Functions):** [https://vercel.com/docs](https://vercel.com/docs)
- **Documentación oficial de Visual Studio Code:** [https://code.visualstudio.com/docs](https://code.visualstudio.com/docs)

## Link del despliegue

https://aplicacion-web-ia.vercel.app/
