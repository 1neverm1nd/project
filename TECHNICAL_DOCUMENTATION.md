# AI-Based Security Incident Management Platform - Technical Documentation

## Executive Summary

This document provides comprehensive technical documentation for the AI-based Security Incident Management Platform, a sophisticated system designed to automate and streamline the management of information security incidents. The platform integrates machine learning classification, automated response rules, real-time notifications, and incident escalation workflows to enable security teams to respond to threats more efficiently.

---

## 1. System Architecture

### 1.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Frontend Layer                            │
│  (React 19 + Tailwind 4 + TypeScript)                           │
│  - Dashboard, Incident Management, Rules, Playbooks, Analytics  │
│  - Multi-language support (RU, KK, EN)                          │
└────────────────────────┬────────────────────────────────────────┘
                         │ tRPC API
┌────────────────────────▼────────────────────────────────────────┐
│                    Backend Layer                                 │
│  (Express 4 + tRPC 11 + Node.js)                               │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ Core Components:                                         │  │
│  │ - Rules Engine (condition evaluation, action execution)  │  │
│  │ - Notification Service (email delivery, templating)      │  │
│  │ - Playbook Executor (predefined action sequences)        │  │
│  │ - Escalation Manager (time-based escalation logic)       │  │
│  │ - ML Classifier (10 incident types)                      │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│                   Data Layer                                     │
│  (MySQL/TiDB + Drizzle ORM)                                     │
│  - Incidents, Rules, Playbooks, Notifications, Escalations     │
│  - Audit Logs, User Preferences, Response Actions              │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 Technology Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend | React | 19.2.1 |
| Frontend Styling | Tailwind CSS | 4.1.14 |
| Frontend UI Components | shadcn/ui | Latest |
| Backend Framework | Express | 4.21.2 |
| RPC Framework | tRPC | 11.6.0 |
| Database ORM | Drizzle ORM | 0.44.5 |
| Database | MySQL/TiDB | - |
| Authentication | Manus OAuth | - |
| Internationalization | react-i18next | 16.5.8 |
| State Management | React Query | 5.90.2 |
| Charts & Analytics | Recharts | 2.15.2 |
| Type Safety | TypeScript | 5.9.3 |

---

## 2. Database Schema

### 2.1 Core Tables

#### `users`
Stores user information and authentication details.

```sql
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  openId VARCHAR(64) UNIQUE NOT NULL,
  name TEXT,
  email VARCHAR(320),
  loginMethod VARCHAR(64),
  role ENUM('user', 'admin', 'analyst') DEFAULT 'user',
  language VARCHAR(10) DEFAULT 'en',
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  lastSignedIn TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### `incidents`
Core incident tracking table.

```sql
CREATE TABLE incidents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type VARCHAR(50) NOT NULL,
  severity ENUM('low', 'medium', 'high', 'critical') NOT NULL,
  status ENUM('open', 'in_progress', 'resolved', 'escalated') DEFAULT 'open',
  sourceIp VARCHAR(45),
  targetIp VARCHAR(45),
  description TEXT,
  notes TEXT,
  assignedTo INT,
  escalated BOOLEAN DEFAULT FALSE,
  escalationLevel INT DEFAULT 0,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (assignedTo) REFERENCES users(id)
);
```

#### `responseRules`
Automated response rules configuration.

```sql
CREATE TABLE responseRules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  enabled BOOLEAN DEFAULT TRUE,
  priority INT DEFAULT 0,
  conditions JSON NOT NULL,
  actions JSON NOT NULL,
  minSeverity ENUM('low', 'medium', 'high', 'critical'),
  incidentTypes JSON,
  createdBy INT,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (createdBy) REFERENCES users(id)
);
```

#### `responsePlaybooks`
Predefined action sequences for common incident types.

```sql
CREATE TABLE responsePlaybooks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  incidentType VARCHAR(50) NOT NULL,
  enabled BOOLEAN DEFAULT TRUE,
  createdBy INT,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (createdBy) REFERENCES users(id)
);
```

#### `playbookActions`
Individual actions within playbooks.

```sql
CREATE TABLE playbookActions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  playbookId INT NOT NULL,
  actionType VARCHAR(50) NOT NULL,
  actionConfig JSON NOT NULL,
  sequenceOrder INT NOT NULL,
  FOREIGN KEY (playbookId) REFERENCES responsePlaybooks(id) ON DELETE CASCADE
);
```

#### `notifications`
Notification history and delivery tracking.

```sql
CREATE TABLE notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  userId INT NOT NULL,
  incidentId INT,
  subject VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  notificationType ENUM('critical_incident', 'escalation', 'status_change', 'rule_triggered'),
  channel ENUM('email', 'in_app') DEFAULT 'email',
  status ENUM('pending', 'sent', 'failed') DEFAULT 'pending',
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  sentAt TIMESTAMP NULL,
  FOREIGN KEY (userId) REFERENCES users(id),
  FOREIGN KEY (incidentId) REFERENCES incidents(id)
);
```

#### `escalationPolicies`
Time-based escalation configuration.

```sql
CREATE TABLE escalationPolicies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  minSeverity ENUM('low', 'medium', 'high', 'critical'),
  escalationTimeMinutes INT NOT NULL,
  escalationActions JSON NOT NULL,
  enabled BOOLEAN DEFAULT TRUE,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

#### `responseActionLogs`
Audit trail for all automated actions.

```sql
CREATE TABLE responseActionLogs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  incidentId INT NOT NULL,
  actionType VARCHAR(50) NOT NULL,
  actionDetails JSON NOT NULL,
  triggeredBy VARCHAR(100),
  ruleId INT,
  status ENUM('success', 'failed', 'pending') DEFAULT 'pending',
  errorMessage TEXT,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (incidentId) REFERENCES incidents(id),
  FOREIGN KEY (ruleId) REFERENCES responseRules(id)
);
```

---

## 3. Backend Components

### 3.1 Rules Engine (`server/automation/rulesEngine.ts`)

The rules engine is the core component responsible for evaluating incident conditions and executing configured actions.

#### Key Functions

```typescript
// Evaluate if an incident matches rule conditions
evaluateConditions(incident: Incident, conditions: RuleCondition[]): boolean

// Execute actions for a triggered rule
executeActions(incident: Incident, actions: RuleAction[]): Promise<ActionResult[]>

// Apply all active rules to an incident
applyRulesToIncident(incident: Incident): Promise<RuleExecutionResult>
```

#### Supported Conditions

- Incident Type: Match specific incident types (brute-force, SQL injection, etc.)
- Severity Level: Match incidents at or above specified severity
- Source IP: Match incidents from specific IP addresses or ranges
- Time-based: Match incidents within specific time windows
- Pattern Matching: Match incidents containing specific keywords or patterns

#### Supported Actions

- **Block IP**: Automatically add source IP to blocklist
- **Notify Analysts**: Send notifications to security team
- **Escalate**: Escalate incident to higher priority
- **Update Status**: Automatically change incident status
- **Create Ticket**: Generate support tickets in external systems
- **Execute Playbook**: Trigger predefined action sequences

### 3.2 Notification Service (`server/automation/notificationService.ts`)

Handles all notification delivery with template support and multi-language capabilities.

#### Key Functions

```typescript
// Send notification to user
sendNotification(notification: Notification): Promise<NotificationResult>

// Render template with variables
renderTemplate(templateId: string, variables: Record<string, any>): Promise<string>

// Check user notification preferences
checkUserPreferences(userId: number, notificationType: string): Promise<boolean>

// Send email with retry logic
sendEmail(to: string, subject: string, content: string): Promise<boolean>
```

#### Notification Types

- **Critical Incident**: Alerts for critical severity incidents
- **Escalation**: Notifications when incidents are escalated
- **Status Change**: Updates when incident status changes
- **Rule Triggered**: Alerts when automated rules execute

### 3.3 Playbook Executor (`server/automation/playbookExecutor.ts`)

Manages execution of predefined action sequences for common incident types.

#### Key Functions

```typescript
// Get playbook for incident type
getPlaybookForIncident(incidentType: string): Promise<Playbook | null>

// Execute playbook actions in sequence
executePlaybook(incident: Incident, playbook: Playbook): Promise<PlaybookExecutionResult>

// Execute individual action
executeAction(action: PlaybookAction, context: ExecutionContext): Promise<ActionResult>
```

#### Predefined Playbooks

1. **Brute-Force Attack Response**
   - Block source IP
   - Notify security team
   - Create incident ticket
   - Escalate if multiple attempts

2. **SQL Injection Response**
   - Block source IP
   - Notify database team
   - Increase monitoring
   - Escalate to security lead

3. **DDoS Attack Response**
   - Activate DDoS mitigation
   - Notify network team
   - Increase bandwidth allocation
   - Escalate to incident commander

### 3.4 Escalation Manager (`server/automation/escalationManager.ts`)

Handles automatic escalation of unresolved incidents based on time thresholds.

#### Key Functions

```typescript
// Check if incident should be escalated
shouldEscalate(incident: Incident, policy: EscalationPolicy): boolean

// Process escalations for all pending incidents
processEscalations(): Promise<EscalationResult[]>

// Get applicable escalation policy for incident
getApplicablePolicy(incident: Incident): Promise<EscalationPolicy | null>
```

#### Escalation Logic

- Incidents are evaluated against escalation policies
- Time thresholds are checked (e.g., escalate if unresolved after 1 hour)
- Escalation actions are executed (notify managers, increase priority)
- Audit logs record all escalation events

---

## 4. Frontend Components

### 4.1 Page Structure

#### Dashboard (`client/src/pages/Home.tsx`)
Main overview with KPI metrics, incident distribution charts, and recent incidents.

#### Rules Management (`client/src/pages/RulesManagement.tsx`)
- List all response rules with enable/disable toggles
- Create new rules with condition and action configuration
- Edit existing rules
- Delete rules with confirmation
- Test rules against sample incidents

#### Playbooks Management (`client/src/pages/PlaybooksManagement.tsx`)
- List all response playbooks
- Create new playbooks with action sequences
- Edit playbook actions
- Delete playbooks
- Execute playbooks on-demand

#### Notifications Center (`client/src/pages/NotificationsCenter.tsx`)
- View notification history with filtering
- Manage notification preferences
- Configure channels (email, in-app)
- Set severity level thresholds
- Configure quiet hours

#### Incident Analytics (`client/src/pages/IncidentAnalytics.tsx`)
- Interactive charts for incident trends
- Severity distribution visualization
- Incident type breakdown
- Status distribution
- Response time metrics
- Resolution rate calculations

### 4.2 Multi-Language Support

The application supports three languages with automatic detection and persistence:

- **English (en)**: Default language
- **Russian (ru)**: Complete Russian translation
- **Kazakh (kk)**: Complete Kazakh translation

#### Language Switcher Component

```typescript
<LanguageSwitcher />
```

Located in the header, allows users to switch languages. Selection is persisted in localStorage.

---

## 5. API Endpoints (tRPC Procedures)

### 5.1 Incident Management

```typescript
// List incidents with filtering
incidents.list(filters: IncidentFilter): Promise<Incident[]>

// Get incident details
incidents.get(id: number): Promise<Incident>

// Create incident
incidents.create(data: CreateIncidentInput): Promise<Incident>

// Update incident
incidents.update(id: number, data: UpdateIncidentInput): Promise<Incident>

// Delete incident
incidents.delete(id: number): Promise<boolean>

// Block IP address
incidents.blockIp(incidentId: number): Promise<BlockResult>
```

### 5.2 Response Rules

```typescript
// List all rules
automation.rules.list(): Promise<ResponseRule[]>

// Get rule details
automation.rules.get(id: number): Promise<ResponseRule>

// Create rule
automation.rules.create(data: CreateRuleInput): Promise<ResponseRule>

// Update rule
automation.rules.update(id: number, data: UpdateRuleInput): Promise<ResponseRule>

// Delete rule
automation.rules.delete(id: number): Promise<boolean>

// Toggle rule enabled status
automation.rules.toggle(id: number): Promise<boolean>

// Test rule against incident
automation.rules.test(ruleId: number, incidentId: number): Promise<TestResult>
```

### 5.3 Playbooks

```typescript
// List all playbooks
automation.playbooks.list(): Promise<ResponsePlaybook[]>

// Get playbook details
automation.playbooks.get(id: number): Promise<ResponsePlaybook>

// Create playbook
automation.playbooks.create(data: CreatePlaybookInput): Promise<ResponsePlaybook>

// Update playbook
automation.playbooks.update(id: number, data: UpdatePlaybookInput): Promise<ResponsePlaybook>

// Delete playbook
automation.playbooks.delete(id: number): Promise<boolean>

// Execute playbook
automation.playbooks.execute(playbookId: number, incidentId: number): Promise<ExecutionResult>
```

### 5.4 Notifications

```typescript
// List notifications
automation.notifications.list(): Promise<Notification[]>

// Get user preferences
automation.notifications.getPreferences(): Promise<NotificationPreferences>

// Update preferences
automation.notifications.updatePreferences(prefs: NotificationPreferences): Promise<void>

// Mark notification as read
automation.notifications.markAsRead(id: number): Promise<void>
```

### 5.5 Escalation

```typescript
// Get escalation policies
automation.escalation.getPolicies(): Promise<EscalationPolicy[]>

// Process pending escalations
automation.escalation.processEscalations(): Promise<EscalationResult[]>

// Get escalation history for incident
automation.escalation.getHistory(incidentId: number): Promise<EscalationEvent[]>
```

---

## 6. Incident Classification

The ML classifier uses TF-IDF vectorization and pattern matching to classify incidents into 10 types:

1. **Brute-Force Attack**: Multiple failed login attempts
2. **SQL Injection**: SQL injection patterns in requests
3. **Phishing**: Suspicious email or URL patterns
4. **Malware**: Malicious file signatures detected
5. **DDoS Attack**: Abnormal traffic volume patterns
6. **Data Exfiltration**: Unusual data access patterns
7. **Privilege Escalation**: Unauthorized privilege changes
8. **Configuration Change**: Unauthorized system modifications
9. **Access Violation**: Unauthorized access attempts
10. **Policy Violation**: Policy compliance violations

---

## 7. Audit Logging

All automated actions are logged in the `responseActionLogs` table with:

- Action type (block IP, notify, escalate, etc.)
- Incident ID and rule ID
- Execution status (success, failed, pending)
- Error messages if applicable
- Timestamp of execution
- Triggered by (rule name or manual action)

This ensures complete traceability of all automated incident responses.

---

## 8. Security Considerations

### 8.1 Access Control

- **Admin Role**: Full access to all features including rule management
- **Analyst Role**: Can view incidents and execute playbooks, but cannot modify rules
- **User Role**: Read-only access to incidents

### 8.2 Data Protection

- All sensitive data (passwords, API keys) are encrypted
- Database connections use SSL/TLS
- API endpoints require authentication via OAuth
- Audit logs are immutable

### 8.3 Rate Limiting

- API endpoints have rate limiting to prevent abuse
- Notification delivery has exponential backoff for failed attempts
- Rule evaluation is optimized to prevent performance degradation

---

## 9. Performance Optimization

### 9.1 Database Indexing

```sql
CREATE INDEX idx_incidents_status ON incidents(status);
CREATE INDEX idx_incidents_severity ON incidents(severity);
CREATE INDEX idx_incidents_createdAt ON incidents(createdAt);
CREATE INDEX idx_rules_enabled ON responseRules(enabled);
CREATE INDEX idx_notifications_userId ON notifications(userId);
```

### 9.2 Caching Strategy

- Response rules are cached in memory with 5-minute TTL
- Playbooks are cached with 10-minute TTL
- User preferences are cached with 15-minute TTL

### 9.3 Query Optimization

- Batch processing for rule evaluation
- Lazy loading of incident details
- Pagination for large result sets

---

## 10. Deployment & Configuration

### 10.1 Environment Variables

```bash
DATABASE_URL=mysql://user:password@host:3306/dbname
JWT_SECRET=your-secret-key
VITE_APP_ID=your-app-id
OAUTH_SERVER_URL=https://api.manus.im
BUILT_IN_FORGE_API_URL=https://forge.manus.im
BUILT_IN_FORGE_API_KEY=your-api-key
```

### 10.2 Database Migration

```bash
# Generate migrations
pnpm drizzle-kit generate

# Apply migrations
pnpm drizzle-kit migrate
```

### 10.3 Build & Deploy

```bash
# Development
pnpm dev

# Production build
pnpm build

# Start production server
pnpm start
```

---

## 11. Testing

### 11.1 Unit Tests

Located in `server/*.test.ts` files using Vitest framework.

```bash
# Run tests
pnpm test

# Run with coverage
pnpm test --coverage
```

### 11.2 Test Coverage

- Rules engine condition evaluation
- Notification template rendering
- Playbook action execution
- Escalation logic
- ML classifier accuracy

---

## 12. Future Enhancements

1. **Advanced Analytics**: Machine learning for incident prediction
2. **Integration APIs**: Webhook support for external systems
3. **Custom Actions**: User-defined action types
4. **Incident Correlation**: Automatic grouping of related incidents
5. **Real-time Collaboration**: Live incident discussion threads
6. **Mobile App**: Native mobile application for on-the-go incident management
7. **SOAR Integration**: Integration with Security Orchestration platforms
8. **Threat Intelligence**: Integration with threat feeds

---

## 13. Troubleshooting

### Common Issues

**Issue**: Rules not triggering
- Check if rules are enabled
- Verify condition logic matches incident data
- Check audit logs for execution errors

**Issue**: Notifications not sending
- Verify user email configuration
- Check notification preferences
- Review email service logs

**Issue**: Playbook execution fails
- Verify all actions are properly configured
- Check incident data matches action requirements
- Review execution logs for specific errors

---

## 14. Support & Contact

For technical support or questions, please refer to the project documentation or contact the development team.

---

**Document Version**: 1.0  
**Last Updated**: March 17, 2026  
**Status**: Complete
