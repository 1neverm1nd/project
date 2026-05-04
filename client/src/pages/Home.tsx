import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { AlertCircle, TrendingUp, CheckCircle2, Shield, Radio, ShieldAlert, Activity, ArrowRight } from "lucide-react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import ErrorBoundary from "@/components/ErrorBoundary";
import { DashboardLayoutSkeleton } from "@/components/DashboardLayoutSkeleton";
import { useMemo } from "react";

export default function Home() {
  const { user, loading: authLoading } = useAuth();
  const [, navigate] = useLocation();
  const localUser = useMemo(() => {
    try {
      const raw = localStorage.getItem("manus-runtime-user-info");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const incidentsQuery = trpc.incident.list.useQuery();
  const incidents = incidentsQuery.data ?? [];

  const incidentsSafe = incidents as any[];
  const latestIncidents = useMemo(
    () =>
      [...incidentsSafe]
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
        )
        .slice(0, 6),
    [incidentsSafe],
  );
  const criticalLane = useMemo(
    () =>
      latestIncidents.filter(
        (i) => i.severity === "critical" || i.severity === "high",
      ),
    [latestIncidents],
  );

  const totalIncidents = incidentsSafe.length;
  const criticalIncidents = incidentsSafe.filter((i) => i.severity === "critical").length;
  const resolvedIncidents = incidentsSafe.filter((i) => i.status === "resolved").length;
  const escalatedIncidents = incidentsSafe.filter((i) => (i.escalationLevel ?? 0) > 0 || i.escalatedAt).length;

  const severityData = [
    { name: "Critical", value: incidentsSafe.filter((i) => i.severity === "critical").length, color: "#ef4444" },
    { name: "High", value: incidentsSafe.filter((i) => i.severity === "high").length, color: "#f97316" },
    { name: "Medium", value: incidentsSafe.filter((i) => i.severity === "medium").length, color: "#eab308" },
    { name: "Low", value: incidentsSafe.filter((i) => i.severity === "low").length, color: "#22c55e" },
  ];

  const incidentTypeCounts = {
    "brute-force": incidentsSafe.filter((i) => i.mlClass === "brute-force").length,
    "sql-injection": incidentsSafe.filter((i) => i.mlClass === "sql-injection").length,
    phishing: incidentsSafe.filter((i) => i.mlClass === "phishing").length,
    malware: incidentsSafe.filter((i) => i.mlClass === "malware").length,
    ddos: incidentsSafe.filter((i) => i.mlClass === "ddos").length,
  };

  const incidentTypeData = [
    { type: "Brute-Force", count: incidentTypeCounts["brute-force"] },
    { type: "SQL Injection", count: incidentTypeCounts["sql-injection"] },
    { type: "Phishing", count: incidentTypeCounts["phishing"] },
    { type: "Malware", count: incidentTypeCounts["malware"] },
    { type: "DDoS", count: incidentTypeCounts["ddos"] },
    {
      type: "Others",
      count:
        totalIncidents -
        (incidentTypeCounts["brute-force"] +
          incidentTypeCounts["sql-injection"] +
          incidentTypeCounts["phishing"] +
          incidentTypeCounts["malware"] +
          incidentTypeCounts["ddos"]),
    },
  ];

  const sameLocalDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  const incidentTrendData = (() => {
    const now = new Date();
    const days = Array.from({ length: 7 }, (_, idx) => {
      const offset = 6 - idx;
      const d = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
      const dayKey = d.toLocaleDateString("en-US", { weekday: "short" });

      const count = incidentsSafe.filter((i) => {
        const ts = i.timestamp instanceof Date ? i.timestamp : new Date(i.timestamp);
        if (Number.isNaN(ts.getTime())) return false;
        return sameLocalDay(ts, d);
      }).length;

      return { date: dayKey, incidents: count };
    });

    return days;
  })();

  if (authLoading || incidentsQuery.isLoading) {
    return <DashboardLayoutSkeleton />;
  }

  if (incidentsQuery.error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <Card className="w-full max-w-xl">
          <CardHeader>
            <CardTitle className="text-red-600">Failed to load dashboard</CardTitle>
            <CardDescription>{incidentsQuery.error.message}</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Please check your backend connection and try again.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <ErrorBoundary>
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-slate-50 to-slate-100">
      {/* Header */}
      <div className="bg-white/90 backdrop-blur border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-3xl font-bold text-gray-900">Security Incident Dashboard</h1>
              <p className="text-gray-600 mt-1">Welcome back, {user?.name || "Security Team"}</p>
              <p className="text-xs text-gray-500 mt-1">
                Analyst: {localUser?.name || user?.name || "-"} ({localUser?.openId || user?.openId || "n/a"})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-3 py-1 text-xs font-medium border border-emerald-200">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                Live Monitoring
              </div>
              <Shield className="w-9 h-9 text-blue-600" />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-lg border bg-background px-3 py-2 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Detection Engine</p>
                <p className="text-sm font-semibold">ML Classifier + Rules</p>
              </div>
              <Activity className="h-4 w-4 text-blue-600" />
            </div>
            <div className="rounded-lg border bg-background px-3 py-2 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Current Risk Pressure</p>
                <p className="text-sm font-semibold">{criticalIncidents > 0 ? "Elevated" : "Stable"}</p>
              </div>
              <ShieldAlert className={`h-4 w-4 ${criticalIncidents > 0 ? "text-red-600" : "text-emerald-600"}`} />
            </div>
            <div className="rounded-lg border bg-background px-3 py-2 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Open incidents</p>
                <p className="text-sm font-semibold">{Math.max(totalIncidents - resolvedIncidents, 0)}</p>
              </div>
              <TrendingUp className="h-4 w-4 text-orange-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {/* Total Incidents */}
          <Card className="hover:shadow-lg transition-shadow">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Incidents</CardTitle>
              <AlertCircle className="h-4 w-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalIncidents}</div>
              <p className="text-xs text-gray-600 mt-1">All incidents in system</p>
            </CardContent>
          </Card>

          {/* Critical Incidents */}
          <Card className="hover:shadow-lg transition-shadow border-red-200 bg-red-50">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Critical</CardTitle>
              <AlertCircle className="h-4 w-4 text-red-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{criticalIncidents}</div>
              <p className="text-xs text-gray-600 mt-1">Require immediate action</p>
            </CardContent>
          </Card>

          {/* Resolved Today */}
          <Card className="hover:shadow-lg transition-shadow border-green-200 bg-green-50">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Resolved</CardTitle>
              <CheckCircle2 className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">{resolvedIncidents}</div>
              <p className="text-xs text-gray-600 mt-1">Closed incidents</p>
            </CardContent>
          </Card>

          {/* Escalated */}
          <Card className="hover:shadow-lg transition-shadow border-orange-200 bg-orange-50">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Escalated</CardTitle>
              <TrendingUp className="h-4 w-4 text-orange-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-600">{escalatedIncidents}</div>
              <p className="text-xs text-gray-600 mt-1">Escalated incidents</p>
            </CardContent>
          </Card>
        </div>

        {/* Charts + Critical lane */}
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 mb-8">
          {/* Incident Trend */}
          <Card className="xl:col-span-2">
            <CardHeader>
              <CardTitle>Incident Trend (7 Days)</CardTitle>
              <CardDescription>Daily incident count</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={incidentTrendData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="incidents" stroke="#3b82f6" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Severity Distribution */}
          <Card>
            <CardHeader>
              <CardTitle>By Severity</CardTitle>
              <CardDescription>Incident distribution</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={severityData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, value }) => `${name}: ${value}`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {severityData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Critical Lane</CardTitle>
              <CardDescription>Latest high-priority incidents</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {criticalLane.length === 0 ? (
                <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                  No high/critical incidents in latest stream.
                </div>
              ) : (
                criticalLane.map((inc) => (
                  <div
                    key={inc.id}
                    className="rounded-md border p-3 bg-background/70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">#{inc.id}</p>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full border ${
                          inc.severity === "critical"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-orange-50 text-orange-700 border-orange-200"
                        }`}
                      >
                        {inc.severity}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 truncate">
                      {inc.mlClass} • {inc.sourceIp}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Charts Row 2 */}
        <div className="grid grid-cols-1 gap-6 mb-8">
          {/* Incident Types */}
          <Card>
            <CardHeader>
              <CardTitle>Incidents by Type</CardTitle>
              <CardDescription>Distribution across incident categories</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={incidentTypeData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="type" angle={-45} textAnchor="end" height={100} />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="count" fill="#3b82f6" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Recent Incidents Snapshot</CardTitle>
            <CardDescription>Latest events entering the pipeline</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {latestIncidents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No incidents yet.</p>
            ) : (
              latestIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="flex items-center justify-between rounded-md border px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      #{inc.id} • {inc.mlClass}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {inc.sourceIp}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] px-2 py-0.5 rounded-full border bg-muted">
                      {inc.status}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={() => navigate("/incidents")}
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Navigate to key features</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Button
                onClick={() => navigate("/incidents")}
                className="w-full bg-blue-600 hover:bg-blue-700"
              >
                View Incidents
              </Button>
              <Button
                onClick={() => navigate("/rules")}
                className="w-full bg-purple-600 hover:bg-purple-700"
              >
                Manage Rules
              </Button>
              <Button
                onClick={() => navigate("/playbooks")}
                className="w-full bg-green-600 hover:bg-green-700"
              >
                View Playbooks
              </Button>
              <Button
                onClick={() => navigate("/analytics")}
                className="w-full bg-orange-600 hover:bg-orange-700"
              >
                Analytics
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
    </ErrorBoundary>
  );
}
