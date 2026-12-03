# Casino 67aura - Tarea 3: Aplicación Web con MongoDB y JWT

Plataforma web full-stack de simulación de casino con créditos virtuales, autenticación mediante **JSON Web Tokens (JWT)** y persistencia de saldos e historial de jugadas en **MongoDB**.

## Integrantes
* Vicente Baeza
* Maillén Andrade

## Proyecto y Despliegue
* **Proyecto seleccionado:** Casino Online con créditos virtuales (`Casino 67aura`)
* **URL Pública:** http://TU_NUEVA_ELASTIC_IP
* **Elastic IP (AWS EC2):** `TU_NUEVA_ELASTIC_IP` *(reemplazar por tu IP elástica actual)*

---

## Arquitectura del Sistema

* **Frontend (`HTML5`, `CSS3`, `Bootstrap 5`, `Alpine.js`):** Vistas responsivas que consumen la API mediante `fetch()`. Al iniciar sesión, el JWT se guarda en `sessionStorage` y se envía en la cabecera `Authorization: Bearer <token>`. Incluye una mesa interactiva de Ruleta Europea (`<canvas>` animado + tablero de apuestas múltiples con Web Audio API).
* **Proxy Inverso (`Nginx`):** Escucha en el puerto `80`, sirve los archivos estáticos del frontend y redirige las rutas `/api/` hacia `http://127.0.0.1:3000`.
* **API Backend (`Node.js` + `Express` + `PM2`):** Corre en `127.0.0.1:3000` bajo el proceso `api-usuarios` administrado por PM2. Hashea contraseñas con `bcrypt`, firma/valida tokens JWT (`HS256`, expiración de 15 minutos) y filtra los datos por usuario autenticado.
* **Base de Datos (`MongoDB`):** Escucha únicamente en `127.0.0.1:27017` sobre la base de datos `casino67aura` con las colecciones `usuarios` (saldo inicial `1000`) y `apuestas`.

---

## Estructura del Proyecto

```text
.
├── api/
│   ├── .env                     # Variables de entorno (no versionado)
│   ├── package.json             # Dependencias del backend
│   └── server.js                # API REST, middleware verificarJWT y lógica de ruleta
├── datos/
│   └── juegos.json              # Catálogo estático de juegos
├── app.js                       # Lógica Alpine.js (listaUsuarios, cuenta, mesaRuleta)
├── diseñoDePágina.css           # Estilos personalizados y tablero de ruleta
├── hub.html                     # Lobby y catálogo interactivo de juegos
├── index.html                   # Inicio y listado protegido de usuarios
├── login.html                   # Inicio de sesión
├── registro.html                # Registro de nuevas cuentas
├── ruleta.html                  # Mesa de Ruleta Europea integrada con MongoDB
├── Ruleta_Francesa_rueda.jpg    # Recurso gráfico del catálogo
└── README.md                    # Documentación del proyecto
```

---

## Rutas de la API y Seguridad JWT

| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/registro` | Pública | Valida usuario ($\ge 3$) y contraseña ($\ge 8$), guarda `claveHash` y crea la cuenta con `1000` fichas. |
| `POST` | `/api/login` | Pública | Verifica credenciales con `bcrypt.compare` y devuelve un JWT válido por `15m`. |
| `GET` | `/api/usuarios` | Protegida | Lista los usuarios registrados sin exponer contraseñas. |
| `GET` | `/api/perfil` | Protegida | Retorna el usuario y `saldo` actual asociado a `req.auth.userId`. |
| `POST` | `/api/depositar` | Protegida | Suma fichas al `saldo` del usuario autenticado en MongoDB. |
| `GET` | `/api/apuestas` | Protegida | Obtiene los últimos 10 giros registrados exclusivamente por `req.auth.userId`. |
| `POST` | `/api/apuestas` | Protegida | Valida saldo, sortea el número (`0-36`) en el servidor, actualiza saldo y guarda la jugada. |

> Si una ruta protegida recibe una petición sin token, con token mal formado o vencido, el servidor responde `HTTP 401 Unauthorized`.

---

## Variables de Entorno y Comandos PM2

### Variables en `api/.env`
```env
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017
DB_NAME=casino67aura
JWT_SECRET=<clave_secreta_jwt>
```

### Operación del servicio en EC2
```bash
pm2 start server.js --name api-usuarios   # Iniciar API
pm2 status                                # Ver estado del proceso
pm2 logs api-usuarios                     # Revisar registros
pm2 restart api-usuarios                  # Reiniciar tras cambios
```

---

## Pruebas Realizadas y Resultados

1. **Registro e inicio de sesión:** Se probaron contraseñas menores a 8 caracteres y claves erróneas (rechazadas con `400`/`401`), y luego credenciales válidas que crean la cuenta con `1000` fichas y almacenan el JWT en `sessionStorage`.
2. **Bloqueo sin JWT (`401`):** Al consultar `curl -i http://TU_NUEVA_ELASTIC_IP/api/perfil` sin cabecera `Authorization`, la API responde `HTTP/1.1 401 Unauthorized`.
3. **Rechazo de token inválido o vencido (`401`):** Al enviar `Authorization: Bearer token.falso.123`, el middleware `verificarJWT` rechaza la petición con `401` y el frontend limpia la sesión.
4. **Aislamiento de datos entre usuarios:** Al jugar con dos cuentas distintas (`prueba1` y `prueba2`), cada sesión muestra únicamente su propio saldo e historial filtrado por `userId`.
5. **Persistencia en MongoDB tras reinicio:** Tras depositar fichas y girar la ruleta, se ejecutó `pm2 restart api-usuarios` y al recargar la web el saldo e historial se mantuvieron intactos.
6. **Integración Frontend + Nginx + Express:** Navegación completa desde la Elastic IP sirviendo las vistas estáticas y enrutando `/api/*` hacia Express (`127.0.0.1:3000`).