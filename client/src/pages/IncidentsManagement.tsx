import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { format } from "date-fns";
import { AlertCircle, Inbox, SearchX, UserCheck, Wifi, WifiOff, Activity, ShieldAlert, AlertTriangle } from "lucide-react";
import ErrorBoundary from "@/components/ErrorBoundary";
import { DashboardLayoutSkeleton } from "@/components/DashboardLayoutSkeleton";
import { useRef } from "react";

const INCIDENT_LABELS = [
  "brute-force",
  "sql-injection",
  "phishing",
  "malware",
  "ddos",
  "privilege-escalation",
  "data-exfiltration",
  "unauthorized-access",
  "port-scanning",
  "vulnerability-exploit",
] as const;

type IncidentLabel = (typeof INCIDENT_LABELS)[number];
type SeverityFilter = "all" | "low" | "medium" | "high" | "critical";
type StatusFilter = "all" | "new" | "investigating" | "resolved" | "false_positive";
type StreamStatus = "connecting" | "connected" | "reconnecting" | "offline";

export default function IncidentsManagement() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const sseInvalidateTimer = useRef<number | null>(null);

  const incidentsQuery = trpc.incident.list.useQuery();
  const labelMutation = trpc.incident.label.useMutation({
    onSuccess: () => {
      toast.success("Label saved");
      utils.incident.list.invalidate();
    },
    onError: (err) => {
      toast.error(err.message ?? "Failed to save label");
    },
  });
  const resolveManyMutation = trpc.incident.resolveMany.useMutation({
    onSuccess: (res) => {
      toast.success(`Resolved ${res.count} incidents`);
      setSelectedIds([]);
      utils.incident.list.invalidate();
    },
    onError: (err) => toast.error(err.message ?? "Bulk resolve failed"),
  });
  const exportManyMutation = trpc.incident.exportMany.useMutation({
    onSuccess: (res) => {
      toast.success(`Marked ${res.count} incidents as exported`);
      setSelectedIds([]);
      utils.incident.list.invalidate();
    },
    onError: (err) => toast.error(err.message ?? "Bulk export failed"),
  });

  const canLabel = user?.role === "analyst" || user?.role === "admin";

  const incidents = incidentsQuery.data ?? [];

  const [drafts, setDrafts] = useState<Record<number, IncidentLabel>>({});
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [streamStatus, setStreamStatus] = useState<StreamStatus>("connecting");
  const [lastPingAt, setLastPingAt] = useState<string | null>(null);

  // Audio alert (browser blocks sound until user gesture, so we gate it by this toggle).
  const [soundEnabled, setSoundEnabled] = useState(false);
  const playedCriticalIdsRef = useRef<Set<number>>(new Set());
  const criticalSeenRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Initialize drafts after the first load (or when data changes).
  useEffect(() => {
    if (!incidentsQuery.data) return;
    const next: Record<number, IncidentLabel> = {};

    for (const inc of incidentsQuery.data as any[]) {
      const existing: IncidentLabel | undefined = inc.userMlClass as any;
      const predicted: IncidentLabel | undefined = inc.mlClass as any;
      next[inc.id] = (existing ?? predicted) as IncidentLabel;
    }

    setDrafts(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidentsQuery.data]);

  const labelOptions = useMemo(() => INCIDENT_LABELS, []);
  const filteredIncidents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (incidents as any[]).filter((inc) => {
      if (severityFilter !== "all" && inc.severity !== severityFilter) return false;
      if (statusFilter !== "all" && inc.status !== statusFilter) return false;
      if (!q) return true;

      const haystack = [
        String(inc.id ?? ""),
        String(inc.sourceIp ?? ""),
        String(inc.mlClass ?? ""),
        String(inc.userMlClass ?? ""),
        String(inc.status ?? ""),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [incidents, search, severityFilter, statusFilter]);
  const filteredIds = useMemo(() => filteredIncidents.map((i: any) => i.id as number), [filteredIncidents]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected =
    filteredIds.length > 0 && filteredIds.every((id) => selectedSet.has(id));
  const hasAnyData = (incidents as any[]).length > 0;
  const openCount = useMemo(
    () =>
      (incidents as any[]).filter(
        (i) => i.status !== "resolved" && i.status !== "false_positive",
      ).length,
    [incidents],
  );
  const criticalCount = useMemo(
    () => (incidents as any[]).filter((i) => i.severity === "critical").length,
    [incidents],
  );
  const mismatchCount = useMemo(
    () =>
      (incidents as any[]).filter(
        (i) =>
          typeof i.userMlClass === "string" &&
          i.userMlClass.length > 0 &&
          i.userMlClass !== i.mlClass,
      ).length,
    [incidents],
  );

  // Real-time updates (SSE): invalidate incident list when new incident arrives.
  useEffect(() => {
    setStreamStatus("connecting");
    const es = new EventSource("/api/incidents/stream");

    const scheduleInvalidate = () => {
      if (sseInvalidateTimer.current) return;
      sseInvalidateTimer.current = window.setTimeout(() => {
        sseInvalidateTimer.current = null;
        utils.incident.list.invalidate();
      }, 400);
    };

    es.addEventListener("connected", () => setStreamStatus("connected"));
    es.addEventListener("incident", () => scheduleInvalidate());
    es.addEventListener("ping", (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data);
        setLastPingAt(payload?.ts ?? new Date().toISOString());
      } catch {
        setLastPingAt(new Date().toISOString());
      }
    });
    es.addEventListener("error", () => setStreamStatus("reconnecting"));

    return () => {
      if (sseInvalidateTimer.current) {
        window.clearTimeout(sseInvalidateTimer.current);
        sseInvalidateTimer.current = null;
      }
      es.close();
      setStreamStatus("offline");
    };
  }, [utils.incident.list]);

  // Reset the audio pattern when sound is enabled.
  useEffect(() => {
    if (!soundEnabled) return;
    playedCriticalIdsRef.current = new Set();
    criticalSeenRef.current = 0;
  }, [soundEnabled]);

  const beepCritical = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;

      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;

      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = 880; // classic alert tone for critical
      gain.gain.value = 0.0001;

      oscillator.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

      oscillator.start(now);
      oscillator.stop(now + 0.2);
    } catch {
      // no-op: avoid breaking UI; audio may still be blocked by the browser
    }
  };

  // Play sound only for new critical incidents:
  // - "NEW" heuristic: timestamp within last 60 seconds
  // - pattern: 2 sounds ON, 1 sound skipped (every 3rd critical is silent)
  useEffect(() => {
    if (!soundEnabled) return;

    const rows = incidentsQuery.data as any[] | undefined;
    if (!rows) return;

    const now = Date.now();

    for (const inc of rows) {
      const id = inc.id as number;
      if (playedCriticalIdsRef.current.has(id)) continue;

      if (inc.severity !== "critical") continue;

      const ts = inc.timestamp ? new Date(inc.timestamp) : null;
      const isFresh = ts && !Number.isNaN(ts.getTime()) && now - ts.getTime() < 60_000;
      if (!isFresh) continue;

      criticalSeenRef.current += 1;
      const shouldPlay = criticalSeenRef.current % 3 !== 0; // 2 on, 1 off
      playedCriticalIdsRef.current.add(id);

      if (shouldPlay) beepCritical();
    }
  }, [incidentsQuery.data, soundEnabled]);

  return (
    <ErrorBoundary>
      <div className="space-y-6 p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Incidents</h1>
            <p className="text-muted-foreground mt-2">
              Analyst feedback loop: save confirmed labels for ML retraining.
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Analyst: {user?.name || "Unknown"} ({user?.openId || "n/a"})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={
                streamStatus === "connected"
                  ? "default"
                  : streamStatus === "reconnecting" || streamStatus === "connecting"
                    ? "secondary"
                    : "outline"
              }
              className="flex items-center gap-1"
            >
              {streamStatus === "connected" ? (
                <Wifi className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              LIVE: {streamStatus}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2 text-[11px]"
              onClick={() => setSoundEnabled((v) => !v)}
            >
              Sound: {soundEnabled ? "ON" : "OFF"}
            </Button>
            {lastPingAt ? (
              <Badge variant="outline" className="hidden sm:inline-flex">
                ping {format(new Date(lastPingAt), "HH:mm:ss")}
              </Badge>
            ) : null}
            {!canLabel && <Badge variant="secondary">Read-only</Badge>}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Card>
            <CardContent className="pt-5 pb-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Open incidents</p>
                <p className="text-2xl font-semibold">{openCount}</p>
              </div>
              <Activity className="h-5 w-5 text-blue-600" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5 pb-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Critical pressure</p>
                <p className="text-2xl font-semibold">{criticalCount}</p>
              </div>
              <ShieldAlert className="h-5 w-5 text-red-600" />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5 pb-4 flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">AI/Human mismatch</p>
                <p className="text-2xl font-semibold">{mismatchCount}</p>
              </div>
              <UserCheck className="h-5 w-5 text-amber-600" />
            </CardContent>
          </Card>
        </div>

        {incidentsQuery.isLoading ? (
          <DashboardLayoutSkeleton />
        ) : incidentsQuery.error ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-600">
                <AlertCircle className="h-5 w-5" />
                Unable to load incidents
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">{incidentsQuery.error.message}</p>
              <Button onClick={() => incidentsQuery.refetch()}>Reconnect</Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardContent className="pt-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="md:col-span-2">
                    <Label>Search</Label>
                    <Input
                      placeholder="Search by id, source IP, class..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label>Severity</Label>
                    <Select
                      value={severityFilter}
                      onValueChange={(v) => setSeverityFilter(v as SeverityFilter)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All</SelectItem>
                        <SelectItem value="critical">Critical</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="low">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Status</Label>
                    <Select
                      value={statusFilter}
                      onValueChange={(v) => setStatusFilter(v as StatusFilter)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All</SelectItem>
                        <SelectItem value="new">New</SelectItem>
                        <SelectItem value="investigating">Investigating</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                        <SelectItem value="false_positive">False Positive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Checkbox
                    checked={allVisibleSelected}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        setSelectedIds(filteredIds);
                      } else {
                        setSelectedIds([]);
                      }
                    }}
                  />
                  <span className="text-sm text-muted-foreground">
                    {selectedIds.length} selected
                  </span>
                  <Button
                    variant="outline"
                    disabled={selectedIds.length === 0 || resolveManyMutation.isPending}
                    onClick={() => resolveManyMutation.mutate({ ids: selectedIds })}
                  >
                    Resolve selected
                  </Button>
                  <Button
                    variant="outline"
                    disabled={selectedIds.length === 0 || exportManyMutation.isPending}
                    onClick={() => exportManyMutation.mutate({ ids: selectedIds })}
                  >
                    Export selected
                  </Button>
                </div>
              </CardContent>
            </Card>

            {!hasAnyData ? (
              <Card>
                <CardContent className="py-16 text-center space-y-3">
                  <Inbox className="mx-auto h-10 w-10 text-muted-foreground" />
                  <h3 className="text-lg font-semibold">No incidents in database</h3>
                  <p className="text-sm text-muted-foreground">
                    Load or seed incidents first, then they will appear here.
                  </p>
                </CardContent>
              </Card>
            ) : filteredIncidents.length === 0 ? (
              <Card>
                <CardContent className="py-16 text-center space-y-3">
                  <SearchX className="mx-auto h-10 w-10 text-muted-foreground" />
                  <h3 className="text-lg font-semibold">No incidents match your filters</h3>
                  <p className="text-sm text-muted-foreground">
                    Try clearing search text or selecting broader filters.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {filteredIncidents.map((inc: any) => {
                  const currentDraft = drafts[inc.id] ?? (inc.userMlClass ?? inc.mlClass);
                  const predicted = inc.mlClass as string | undefined;
                  const savedHuman = inc.userMlClass as string | undefined;
                  const hasSavedHuman = typeof savedHuman === "string" && savedHuman.length > 0;
                  const isMismatch =
                    hasSavedHuman && typeof predicted === "string" && savedHuman !== predicted;

                  const parsedTs = inc.timestamp ? new Date(inc.timestamp) : null;
                  const isFresh =
                    parsedTs && !Number.isNaN(parsedTs.getTime()) && Date.now() - parsedTs.getTime() < 60_000;

                  const severity = String(inc.severity ?? "medium");
                  const severityRibbon =
                    severity === "critical"
                      ? { bg: "bg-red-50", border: "border-red-200", text: "text-red-700" }
                      : severity === "high"
                        ? { bg: "bg-orange-50", border: "border-orange-200", text: "text-orange-700" }
                        : severity === "medium"
                          ? { bg: "bg-amber-50", border: "border-amber-200", text: "text-amber-700" }
                          : { bg: "bg-emerald-50", border: "border-emerald-200", text: "text-emerald-700" };

                  return (
                    <Card key={inc.id}>
                      <CardHeader className="pb-3">
                        <div
                          className={`rounded-md border ${severityRibbon.border} ${severityRibbon.bg} px-3 py-2`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide ${severityRibbon.text}`}>
                              <AlertTriangle className="h-3.5 w-3.5" />
                              ALERT: {severity.toUpperCase()}
                            </span>

                            {isFresh ? (
                              <Badge variant="secondary" className="animate-pulse">
                                NEW
                              </Badge>
                            ) : null}

                            {hasSavedHuman ? (
                              <Badge variant={isMismatch ? "destructive" : "default"}>
                                {isMismatch ? "Mismatch" : "Match"}
                              </Badge>
                            ) : null}

                            <Badge variant="outline" className="text-[11px]">
                              {inc.status}
                            </Badge>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <Checkbox
                              checked={selectedSet.has(inc.id)}
                              onCheckedChange={(checked) => {
                                setSelectedIds((prev) => {
                                  const set = new Set(prev);
                                  if (checked) set.add(inc.id);
                                  else set.delete(inc.id);
                                  return Array.from(set);
                                });
                              }}
                            />
                            <CardTitle className="text-lg">Incident #{inc.id}</CardTitle>
                            <Badge variant={inc.status === "resolved" ? "default" : "secondary"}>
                              {inc.status}
                            </Badge>
                            <Badge variant="outline">{inc.severity}</Badge>
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {inc.timestamp
                              ? format(new Date(inc.timestamp), "yyyy-MM-dd HH:mm")
                              : "-"}
                          </div>
                        </div>
                        <div className="mt-3 h-px bg-gradient-to-r from-border via-border/40 to-transparent" />
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="space-y-2">
                            <Label>Source IP</Label>
                            <div className="text-sm font-mono">{inc.sourceIp}</div>
                          </div>
                          <div className="space-y-2">
                            <Label>ML predicted</Label>
                            <div className="text-sm">{inc.mlClass}</div>
                          </div>
                          <div className="space-y-2">
                            <Label>Analyst label</Label>
                            <Select
                              disabled={!canLabel || labelMutation.isPending}
                              value={String(currentDraft)}
                              onValueChange={(value) => {
                                setDrafts((prev) => ({
                                  ...prev,
                                  [inc.id]: value as IncidentLabel,
                                }));
                              }}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {labelOptions.map((t) => (
                                  <SelectItem key={t} value={t}>
                                    {t.replace(/-/g, " ")}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 flex-wrap">
                          <Button
                            disabled={!canLabel || labelMutation.isPending}
                            onClick={() => {
                              const userMlClass = drafts[inc.id] as IncidentLabel | undefined;
                              if (!userMlClass) {
                                toast.error("Label is required");
                                return;
                              }

                              labelMutation.mutate({
                                id: inc.id as number,
                                userMlClass,
                              });
                            }}
                          >
                            {labelMutation.isPending ? "Saving..." : "Save Label"}
                          </Button>
                          {hasSavedHuman ? (
                            <Badge variant={isMismatch ? "destructive" : "default"}>
                              {isMismatch ? "Mismatch" : "Match"}: AI={predicted} / Human={savedHuman}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="flex items-center gap-1">
                              <UserCheck className="h-3 w-3" />
                              Human label not set
                            </Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </ErrorBoundary>
  );
}

