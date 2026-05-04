import { useMemo } from "react";
import { trpc } from "@/lib/trpc"; // Используем твой экспорт trpc
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Loader2, TrendingUp, CheckCircle2, AlertTriangle } from "lucide-react";

export default function IncidentAnalytics() {
  const { data: incidents, isLoading, error } = trpc.incident.list.useQuery();

  const analytics = useMemo(() => {
    if (!incidents || !Array.isArray(incidents)) return null;

    const total = incidents.length;
    const resolved = incidents.filter(
      (i: any) => i.status === "resolved" || i.status === "closed"
    ).length;

    // Группировка по критичности (severity) для круговой диаграммы
    const severityMap: Record<string, number> = {};
    incidents.forEach((i: any) => {
      const s = i.severity || "medium";
      severityMap[s] = (severityMap[s] || 0) + 1;
    });
    const severityData = Object.entries(severityMap).map(([name, value]) => ({
      name,
      value,
    }));

    const timelineData = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - idx));
      const key = d.toLocaleDateString("en-US", { weekday: "short" });
      const count = incidents.filter((i: any) => {
        const ts = new Date(i.timestamp);
        return (
          ts.getFullYear() === d.getFullYear() &&
          ts.getMonth() === d.getMonth() &&
          ts.getDate() === d.getDate()
        );
      }).length;
      return { day: key, incidents: count };
    });

    const critical = incidents.filter((i: any) => i.severity === "critical").length;
    const high = incidents.filter((i: any) => i.severity === "high").length;

    return { total, resolved, severityData, timelineData, critical, high };
  }, [incidents]);

  if (isLoading)
    return (
      <div className="p-10 text-center">
        <Loader2 className="animate-spin inline mr-2" /> Loading MySQL Data...
      </div>
    );
  if (error)
    return (
      <div className="p-10 text-red-500 text-center font-bold">
        Error: {error.message}
      </div>
    );

  const COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e"];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Incident Analytics</h1>
          <p className="text-muted-foreground mt-2">
            Real-time visibility into severity, closure rate, and threat pressure.
          </p>
        </div>
        <Badge variant="outline" className="mt-1">
          Live from incident stream
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Total Incidents</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="text-4xl font-bold text-blue-600">
              {analytics?.total}
            </div>
            <TrendingUp className="h-5 w-5 text-blue-600" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Resolved</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="text-4xl font-bold text-green-600">
              {analytics?.resolved}
            </div>
            <CheckCircle2 className="h-5 w-5 text-green-600" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Critical</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="text-4xl font-bold text-red-600">
              {analytics?.critical ?? 0}
            </div>
            <AlertTriangle className="h-5 w-5 text-red-600" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>High</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div className="text-4xl font-bold text-orange-600">
              {analytics?.high ?? 0}
            </div>
            <AlertTriangle className="h-5 w-5 text-orange-600" />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <Card className="p-4 xl:col-span-1">
        <CardHeader>
          <CardTitle>Severity Distribution</CardTitle>
        </CardHeader>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={analytics?.severityData}
                cx="50%"
                cy="50%"
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
                label
              >
                {analytics?.severityData.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="p-4 xl:col-span-2">
        <CardHeader>
          <CardTitle>Incident Trend (7 Days)</CardTitle>
        </CardHeader>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={analytics?.timelineData ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="incidents"
                stroke="#3b82f6"
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
      </div>
    </div>
  );
}
