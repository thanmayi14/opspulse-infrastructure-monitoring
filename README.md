# OpsPulse – Infrastructure Monitoring & Incident Management Platform

**OpsPulse** is a full-stack infrastructure monitoring and incident management platform built using the MERN stack. It helps teams monitor service health, detect outages, manage incidents and receive real-time operational updates.

The application provides role-based access control, automated heartbeat monitoring, incident tracking, audit timelines and real-time notifications.

**Live Demo:** [Add your Vercel production URL]

**Backend API:** https://opspulse-api-2bmb.onrender.com

**GitHub Repository:** https://github.com/thanmayi14/opspulse-infrastructure-monitoring

---

## 1. Problem Statement

Infrastructure downtime can affect application availability, user experience and business operations. Without continuous monitoring and a structured incident management process, teams may struggle to identify service failures and coordinate recovery activities.

OpsPulse addresses this problem by providing a centralized platform to:

- Monitor the health of infrastructure services.
- Detect service failures through heartbeat monitoring.
- Automatically create incidents when services go down.
- Track incident acknowledgement, assignment and resolution.
- Maintain an audit history of incident activities.
- Deliver real-time updates to authenticated users.

## 2. Key Features

### Authentication and Role-Based Access Control
- User registration and login.
- Secure password hashing using bcrypt.
- JWT-based authentication.
- Three roles: Admin, DevOps Engineer and Developer.
- Admin-controlled user role management.
- Token invalidation when user roles change.

### Service Health Monitoring
- Create, view, edit and delete monitored services.
- Configure heartbeat intervals and timeout values.
- Generate secure heartbeat tokens.
- Validate incoming heartbeat requests.
- Automatically identify unhealthy services.
- Restore service health when valid heartbeats resume.

### Incident Management
- Automatically create incidents when monitored services go down.
- View active incidents and incident history.
- Acknowledge incidents.
- Assign incidents to workspace members.
- Resolve incidents with resolution notes.
- Maintain an audit timeline of incident actions.

### Real-Time Updates
- Socket.IO integration.
- Real-time incident creation and status updates.
- JWT authentication for WebSocket connections.
- Automatic disconnection of expired sessions.

### Runbook Management
- Create, view, edit and delete operational runbooks.
- Organize operational response instructions for incident handling.

## 3. Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React.js, Vite, JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcrypt |
| Real-time communication | Socket.IO |
| API communication | Axios |
| Testing | Node.js Test Runner, Supertest |
| Version control | Git, GitHub |
| Backend deployment | Render |
| Frontend deployment | Vercel |
| Database hosting | MongoDB Atlas |
| AI development assistance | Code0 VS Code Extension |

## 4. Application Architecture

OpsPulse follows a client-server architecture.

```text
              USER
                |
                v
       React + Vite Frontend
             (Vercel)
                |
         HTTP / REST API
                |
                v
       Node.js + Express API
             (Render)
                |
        -----------------
        |       |       |
        v       v       v
      Auth   Services Incidents
        |       |       |
        -----------------
                |
                v
          MongoDB Atlas
                |
                v
       Monitoring Background Job
                |
                v
       Incident Detection
                |
                v
       Socket.IO Notifications
                |
                v
       React Dashboard Updates
```

### Architecture Overview

- The React frontend provides the user interface and dashboard.
- Axios communicates with the Express REST API.
- Express handles authentication, authorization and business logic.
- Mongoose manages MongoDB database operations.
- MongoDB Atlas stores users, services, incidents and related records.
- A background monitoring job checks service health every 15 seconds.
- Socket.IO broadcasts authenticated real-time incident updates.

## 5. Project Structure

```text
opspulse-infrastructure-monitoring/
│
├── client/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.js
│
├── server/
│   ├── server.js
│   ├── app.js
│   ├── db.js
│   ├── env.js
│   ├── authService.js
│   ├── monitorServices.js
│   ├── incidentService.js
│   ├── socket.js
│   ├── User.js
│   ├── Service.js
│   ├── Incident.js
│   ├── package.json
│   └── .env.example
│
└── README.md
```

## 6. Installation and Setup

### Prerequisites

- Node.js and npm
- MongoDB Atlas account or local MongoDB installation
- Git
- VS Code

### Step 1: Clone the Repository

```bash
git clone https://github.com/thanmayi14/opspulse-infrastructure-monitoring.git

cd opspulse-infrastructure-monitoring
```

### Step 2: Configure the Backend

Navigate to the server directory:

```bash
cd server
npm install
```

Copy `.env.example` to `.env` and configure the environment variables.

Example:

```env
PORT=3000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_random_secret_of_at_least_32_characters
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your_secure_admin_password
CLIENT_ORIGIN=http://localhost:5173
```

**Important:**
- Replace the MongoDB connection string with your own.
- Use a strong random JWT secret of at least 32 characters.
- Set both Admin bootstrap variables to create the initial Admin account.
- The Admin bootstrap hashes the password and does nothing once an Admin already exists.
- Keep `.env` private. Never commit credentials to GitHub.

### Step 3: Start the Backend

From the `server` directory:

```bash
npm run dev
```

The backend runs on:

```text
http://localhost:3000
```

### Step 4: Configure the Frontend

Open another terminal and navigate to the client directory:

```bash
cd client
npm install
```

Create a `.env` file inside `client`:

```env
VITE_API_URL=http://localhost:3000/api
```

### Step 5: Start the Frontend

```bash
npm run dev
```

The Vite development server normally runs at:

```text
http://localhost:5173
```

Open the URL in your browser to access OpsPulse.

## 7. Environment Variables

### Backend

| Variable | Description |
|---|---|
| PORT | Backend server port; defaults to 3000 |
| MONGODB_URI | MongoDB connection string |
| JWT_SECRET | Secret used to sign JWTs |
| ADMIN_EMAIL | Initial Admin email |
| ADMIN_PASSWORD | Initial Admin password |
| CLIENT_ORIGIN | Allowed frontend origin |

### Frontend

| Variable | Description |
|---|---|
| VITE_API_URL | Backend API base URL |

For production deployment, configure these variables in the respective hosting dashboards instead of committing environment files.

## 8. API Endpoints

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a user |
| POST | `/api/auth/login` | Authenticate a user |
| GET | `/api/auth/me` | Get current user |
| GET | `/api/auth/users` | List users (Admin) |
| PATCH | `/api/auth/users/:userId/role` | Change user role (Admin) |

### Services and Monitoring

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/services` | List services |
| POST | `/api/services` | Create service |
| POST | `/api/heartbeat` | Submit service heartbeat |

Service management also supports editing, deleting and rotating heartbeat tokens through the service API.

### Incidents

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/incidents` | List incidents |
| GET | `/api/incidents/:incidentId` | Get incident details |
| POST | `/api/incidents/:incidentId/acknowledge` | Acknowledge incident |
| POST | `/api/incidents/:incidentId/assign` | Assign incident |
| POST | `/api/incidents/:incidentId/resolve` | Resolve incident |

Authenticated requests use:

```http
Authorization: Bearer <JWT>
```

Heartbeat requests use:

```http
x-heartbeat-token: <HEARTBEAT_TOKEN>
```

## 9. Testing and Validation

Backend tests can be executed from the repository root:

```bash
npm --prefix server test
```

The integration tests use a separate test database. Configure `MONGODB_TEST_URI` with a database name ending in `_test` or `-test`.

If it is not configured, tests use:

```text
mongodb://127.0.0.1:27017/opspulse_test
```

The tests clear collections only in the designated test database.

### Important Validation Areas

- User registration and login.
- Password hashing and JWT authentication.
- Role-based authorization.
- Service creation and heartbeat validation.
- Automatic service health monitoring.
- Incident creation and state transitions.
- Incident audit history.
- Socket.IO authentication and updates.
- Database constraints and duplicate incident prevention.

## Screenshots

### 1. Login Page
![OpsPulse Login](screenshots/login.png)

### 2. Dashboard
![OpsPulse Dashboard](screenshots/dashboard.png)

### 3. Services Management
![Services Page](screenshots/services.png)

### 4. Incident Management
![Incidents Page](screenshots/incidents.png)

### 5. Incident Details and Audit Timeline
![Incident Details](screenshots/05-incident-details.png)

### 6. Service Dependencies
![Service Dependencies](screenshots/dependencies.png)

### 7. Runbook Management
![Runbooks Page](screenshots/06-runbooks.png)


## Testing and Validation

The major application workflows were tested to verify functionality and reliability.

| Feature | Validation |
|---|---|
| Authentication | Registration and login tested |
| Service Management | Service creation and heartbeat token validation tested |
| Health Monitoring | Healthy and down service states verified |
| Incident Detection | Automatic incident creation after service timeout tested |
| Incident Management | Acknowledgement and resolution workflows tested |
| Runbooks | Runbook creation, editing and deletion tested |
| Backend | Automated backend test suite executed |

### Known Limitations
- The application currently supports a single workspace.
- User role management is available through protected backend APIs; a dedicated frontend user-management page is not currently included.
- Incident resolution requires an operator action, even after service health is restored.

## 11. Deployment

OpsPulse is deployed using the following services:

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend API | Render |
| Database | MongoDB Atlas |

### Production Configuration

- The frontend is deployed from the `client` directory.
- The backend is deployed from the `server` directory.
- The frontend uses `VITE_API_URL` to communicate with the deployed backend.
- The backend uses `CLIENT_ORIGIN` to configure the frontend origin for cross-origin and Socket.IO connections.

**Backend URL:** https://opspulse-api-2bmb.onrender.com

**Frontend URL:** [Add your Vercel URL]

## 12. Known Limitations

- The current application supports a single workspace rather than multi-tenancy.
- A heartbeat restoring service health does not automatically resolve an incident. An authorized operator must resolve it.
- The current monitoring job runs within the backend process.
- A request that has already passed authorization can finish if a role change occurs while its handler is running.
- Production deployment and real-time behavior should be tested with the actual hosting configuration.

## 13. AI Development Experience – Code0

The Frigga Cloud assessment required the use of the Code0 VS Code Extension during application development.

The following section documents the development activities performed with Code0.

| No. | Development activity | How Code0 assisted | Independent verification and outcome |
|---|---|---|---|
| 1 | Project architecture and planning | [Describe your actual Code0 usage] | [Describe what you reviewed or verified] |
| 2 | Backend API development | [Describe your actual Code0 usage] | [Mention API tests or manual checks] |
| 3 | Database integration | [Describe your actual Code0 usage] | [Explain how you verified MongoDB operations] |
| 4 | Authentication and authorization | [Describe your actual Code0 usage] | [Explain how you tested roles and access] |
| 5 | Debugging and testing | [Describe your actual Code0 usage] | [Explain the bugs fixed and tests performed] |

### Independent Verification

All AI-assisted implementation must be reviewed and understood before being accepted into the project. Important verification activities include:

- Reviewing generated code and understanding its purpose.
- Running backend tests.
- Checking API responses.
- Validating MongoDB operations.
- Testing user roles and access restrictions.
- Testing service monitoring and incident workflows.

*Complete this section with the actual Code0 prompts, tasks, assistance received and verification you personally performed. Do not claim activities that did not happen.*

## 14. Future Enhancements

- Multi-workspace support.
- Advanced monitoring metrics and analytics.
- Email and messaging notifications.
- More detailed incident reporting.
- Monitoring dashboards with historical performance data.
- Integration with external monitoring systems.

## 15. Conclusion

OpsPulse demonstrates a full-stack MERN application for infrastructure monitoring and incident management.

The project combines secure authentication, role-based authorization, automated service health checks, incident lifecycle management, MongoDB data persistence and real-time communication.

It was developed to demonstrate practical software engineering skills, structured application development, API integration, database management, testing and deployment practices.

---

