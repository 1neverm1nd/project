# Security Incident Management Platform - User Guide

## Table of Contents

1. [Getting Started](#getting-started)
2. [Dashboard Overview](#dashboard-overview)
3. [Managing Incidents](#managing-incidents)
4. [Setting Up Response Rules](#setting-up-response-rules)
5. [Creating Response Playbooks](#creating-response-playbooks)
6. [Managing Notifications](#managing-notifications)
7. [Analyzing Incident Data](#analyzing-incident-data)
8. [Multi-Language Support](#multi-language-support)
9. [Best Practices](#best-practices)
10. [FAQ](#faq)

---

## Getting Started

### Logging In

1. Navigate to the application URL
2. Click "Login" button
3. Authenticate using your organization's OAuth provider
4. You will be redirected to the dashboard

### First-Time Setup

1. **Set Your Language**: Click the language switcher in the header to select your preferred language (English, Russian, or Kazakh)
2. **Configure Notification Preferences**: Go to Notifications Center → Preferences to set up your notification channels and preferences
3. **Review Existing Rules**: Visit Rules Management to understand current automated response rules

---

## Dashboard Overview

The Dashboard provides a comprehensive view of your security incident landscape.

### Key Metrics

- **Total Incidents**: Count of all incidents in the system
- **Critical Incidents**: Number of critical severity incidents requiring immediate attention
- **Resolved Today**: Incidents resolved in the current day
- **Average Response Time**: Average time from incident creation to resolution

### Charts

- **Incidents by Type**: Distribution of incidents across different types (brute-force, SQL injection, phishing, etc.)
- **Incidents by Severity**: Breakdown of incidents by severity level (critical, high, medium, low)
- **Recent Incidents**: List of the most recently created incidents with quick action buttons

### Automation Status

- **Active Rules**: Number of enabled response rules
- **Triggered Today**: Count of automated rules that executed today

---

## Managing Incidents

### Viewing Incidents

1. Navigate to **Incidents** from the main menu
2. View the list of all incidents with key information:
   - Incident type and severity
   - Current status
   - Source and target IP addresses
   - Creation and last update timestamps

### Filtering and Searching

Use the filter options to narrow down incidents:

- **By Type**: Select specific incident types
- **By Severity**: Filter by severity level
- **By Status**: Show only open, in-progress, resolved, or escalated incidents
- **By IP Address**: Search for incidents involving specific IP addresses

### Viewing Incident Details

Click on any incident to view full details:

- Complete incident description
- Source and target IP addresses
- Incident classification and confidence score
- Current status and assigned analyst
- Notes and comments from team members
- Response history and actions taken

### Taking Action on Incidents

#### Update Status

1. Open incident details
2. Click "Update Status" button
3. Select new status (In Progress, Resolved, Escalated)
4. Add optional notes
5. Click "Save"

#### Block IP Address

1. Open incident details
2. Click "Block IP" button
3. Confirm the IP address to be blocked
4. Click "Confirm"
5. The IP will be added to the blocklist and all future connections from this IP will be rejected

#### Escalate Incident

1. Open incident details
2. Click "Escalate" button
3. Select escalation level (1, 2, 3)
4. Add escalation notes
5. Click "Escalate"
6. Incident will be marked as escalated and notifications will be sent to escalation contacts

---

## Setting Up Response Rules

Response rules enable automated incident handling based on specific conditions.

### Understanding Rules

A response rule consists of:

- **Name**: Descriptive name for the rule
- **Conditions**: Criteria that must be met for the rule to trigger
- **Actions**: Automated actions to execute when conditions are met
- **Priority**: Execution order when multiple rules match
- **Status**: Enable/disable the rule

### Creating a New Rule

1. Navigate to **Rules Management**
2. Click "Create Rule" button
3. Fill in rule details:
   - **Rule Name**: e.g., "Block Brute-Force Attacks"
   - **Description**: Explain the rule's purpose
   - **Minimum Severity**: Select minimum severity level to trigger rule
   - **Incident Types**: Select which incident types this rule applies to

4. **Configure Conditions**:
   - Click "Add Condition"
   - Select condition type (Incident Type, Severity, Source IP, Pattern)
   - Set condition values
   - Repeat for multiple conditions (AND logic applies)

5. **Configure Actions**:
   - Click "Add Action"
   - Select action type:
     - **Block IP**: Automatically block source IP
     - **Notify Analysts**: Send notification to security team
     - **Escalate**: Escalate incident to higher priority
     - **Update Status**: Change incident status automatically
   - Configure action parameters
   - Repeat for multiple actions

6. Click "Save Rule"

### Example Rules

#### Rule 1: Auto-Block Brute-Force Attacks

```
Name: Block Brute-Force Attacks
Conditions:
  - Incident Type = Brute-Force
  - Severity >= High
Actions:
  - Block IP (source)
  - Notify Analysts (email)
  - Escalate (level 1)
```

#### Rule 2: Escalate Unresolved Critical Incidents

```
Name: Escalate Critical Incidents
Conditions:
  - Severity = Critical
  - Status = Open
  - Created > 1 hour ago
Actions:
  - Escalate (level 2)
  - Notify Manager (email)
```

### Testing Rules

1. Open rule details
2. Click "Test Rule" button
3. Select an incident to test against
4. Review the test results
5. Verify that conditions match and actions would execute correctly

### Enabling/Disabling Rules

- Click the toggle switch next to any rule to enable or disable it
- Disabled rules will not execute even if conditions are met

---

## Creating Response Playbooks

Response playbooks are predefined sequences of actions for common incident types.

### Understanding Playbooks

A playbook consists of:

- **Name**: Descriptive name (e.g., "SQL Injection Response")
- **Incident Type**: Which incident type this playbook handles
- **Actions**: Ordered sequence of actions to execute

### Creating a New Playbook

1. Navigate to **Playbooks Management**
2. Click "Create Playbook" button
3. Fill in playbook details:
   - **Playbook Name**: e.g., "SQL Injection Response"
   - **Description**: Explain the playbook's purpose
   - **Incident Type**: Select the incident type this playbook handles

4. **Add Actions**:
   - Click "Add Action"
   - Select action type and configure parameters
   - Repeat to add multiple actions
   - Actions execute in the order specified

5. Click "Save Playbook"

### Example Playbooks

#### Playbook 1: SQL Injection Response

```
1. Block source IP
2. Notify database team
3. Increase monitoring on affected database
4. Create incident ticket
5. Escalate to security lead
```

#### Playbook 2: DDoS Attack Response

```
1. Activate DDoS mitigation
2. Notify network team
3. Increase bandwidth allocation
4. Enable rate limiting
5. Escalate to incident commander
```

### Executing Playbooks

#### Manual Execution

1. Open an incident
2. Click "Execute Playbook" button
3. Select the playbook to execute
4. Review the actions that will be performed
5. Click "Execute"
6. Monitor the execution progress

#### Automatic Execution

Playbooks can be triggered automatically by response rules:

1. Create or edit a response rule
2. Add a "Execute Playbook" action
3. Select which playbook to execute
4. Save the rule

Now whenever the rule conditions are met, the playbook will automatically execute.

---

## Managing Notifications

### Notification Preferences

1. Navigate to **Notifications Center**
2. Click "Preferences" button
3. Configure your notification settings:

#### Notification Channels

- **Email Notifications**: Receive alerts via email
- **In-App Notifications**: See alerts within the application

#### Severity Levels

- **Critical Incidents**: Receive notifications for critical incidents
- **High Severity**: Receive notifications for high severity incidents
- **Medium Severity**: Receive notifications for medium severity incidents

#### Event Types

- **Status Changes**: Notified when incident status changes
- **Escalations**: Notified when incidents are escalated
- **Rule Triggered**: Notified when automated rules execute

#### Quiet Hours

- Enable quiet hours to prevent notifications during specific times
- Set start and end times (e.g., 22:00 - 08:00)
- Critical incidents will still notify you even during quiet hours

4. Click "Save Preferences"

### Viewing Notification History

1. Navigate to **Notifications Center**
2. View your notification history with:
   - Notification type and subject
   - Content preview
   - Delivery status (Sent, Failed)
   - Delivery channel (Email, In-App)
   - Timestamp

---

## Analyzing Incident Data

The Analytics Dashboard provides insights into incident patterns and response metrics.

### Key Metrics

- **Total Incidents**: Overall incident count
- **Resolution Rate**: Percentage of resolved incidents
- **Escalated Incidents**: Number of escalated incidents
- **Average Response Time**: Average time to resolve incidents

### Charts and Visualizations

#### Incidents Over Time (30 Days)

Line chart showing daily incident count trend. Use this to identify:
- Peak incident times
- Trend direction (increasing/decreasing)
- Anomalies or spikes

#### Incidents by Severity

Pie chart showing distribution across severity levels:
- Critical (red)
- High (orange)
- Medium (yellow)
- Low (green)

#### Incidents by Type

Bar chart showing count of each incident type:
- Brute-Force Attacks
- SQL Injections
- Phishing
- Malware
- DDoS Attacks
- And others...

#### Incidents by Status

Bar chart showing distribution across status:
- Open
- In Progress
- Resolved
- Escalated

### Using Analytics for Decision Making

1. **Identify Trends**: Look for patterns in incident types and severity
2. **Measure Response Effectiveness**: Track resolution rates and response times
3. **Allocate Resources**: Use data to determine where to focus security efforts
4. **Validate Rules**: Check if automated rules are reducing manual work
5. **Report to Management**: Use charts and metrics for executive reporting

---

## Multi-Language Support

The platform supports three languages: English, Russian, and Kazakh.

### Changing Language

1. Click the language switcher icon (globe) in the header
2. Select your preferred language:
   - English (EN)
   - Русский (RU)
   - Қазақша (KK)
3. The interface will immediately switch to the selected language
4. Your preference is saved for future sessions

### Language Coverage

All UI elements, labels, and messages are translated:
- Dashboard and navigation
- Incident management
- Rules and playbooks
- Notifications
- Analytics
- Settings and preferences

---

## Best Practices

### 1. Regular Rule Review

- Review response rules monthly to ensure they remain relevant
- Update rules based on new threat patterns
- Remove rules that are no longer needed

### 2. Playbook Maintenance

- Keep playbooks up-to-date with current procedures
- Test playbooks regularly to ensure they work correctly
- Document any changes to playbooks

### 3. Notification Management

- Customize notification preferences to avoid alert fatigue
- Use quiet hours to prevent notifications during off-hours
- Regularly review notification history to identify patterns

### 4. Incident Documentation

- Always add notes to incidents explaining actions taken
- Document the root cause when incidents are resolved
- Link related incidents to track patterns

### 5. Escalation Procedures

- Clearly define escalation levels and contacts
- Ensure escalation rules match your organization's procedures
- Test escalation workflows regularly

### 6. Performance Optimization

- Archive resolved incidents after 90 days
- Clean up old rules and playbooks
- Monitor system performance and resource usage

---

## FAQ

### Q: What should I do if a rule is triggering too frequently?

A: You can adjust the rule conditions to be more specific:
1. Open the rule in Rules Management
2. Review and refine the conditions
3. Consider adding additional conditions to reduce false positives
4. Test the updated rule before saving

### Q: Can I undo a playbook execution?

A: Playbook executions are logged but cannot be automatically undone. However:
1. You can manually reverse actions (e.g., unblock an IP)
2. All actions are logged in the audit trail
3. Contact your administrator if you need to reverse critical actions

### Q: How do I know if my rules are working?

A: Check the following:
1. View the rule execution logs in the audit trail
2. Check the "Triggered Today" metric on the dashboard
3. Review the response action logs for the rule
4. Test the rule manually using the "Test Rule" feature

### Q: Can I create rules that execute other playbooks?

A: Yes! When creating a rule action, select "Execute Playbook" and choose which playbook to run.

### Q: What happens if multiple rules match the same incident?

A: All matching rules execute in priority order (highest priority first). Actions from all matching rules are executed sequentially.

### Q: How long are notifications kept in history?

A: Notification history is kept for 90 days. Older notifications are automatically archived.

### Q: Can I export incident data?

A: Yes, use the "Export" button on the Incidents page to download incident data in CSV format.

### Q: What should I do if I receive too many notifications?

A: Adjust your notification preferences:
1. Go to Notifications Center → Preferences
2. Disable notifications for lower severity levels
3. Enable quiet hours for off-hours
4. Uncheck event types you don't need to be notified about

---

## Support

For additional help or to report issues, please contact your system administrator or the support team.

**Document Version**: 1.0  
**Last Updated**: March 17, 2026
