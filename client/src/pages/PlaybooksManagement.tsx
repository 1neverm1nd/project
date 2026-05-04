import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, Plus, Edit2, Trash2, Settings, Activity, ShieldCheck, Route } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

const INCIDENT_TYPES = [
  "brute-force",
  "sql-injection",
  "phishing",
  "malware",
  "ddos",
  "data-exfiltration",
  "privilege-escalation",
  "lateral-movement",
  "credential-theft",
  "zero-day",
];

const PlaybookFormSchema = z.object({
  name: z.string().min(1, "Playbook name is required"),
  description: z.string().optional(),
  incidentType: z.string().min(1, "Incident type is required"),
  enabled: z.boolean(),
});

const PLAYBOOK_PREVIEW_STEPS: Record<string, string[]> = {
  "brute-force": ["Block source IP", "Notify SOC analyst", "Set incident to investigating"],
  "sql-injection": ["Isolate source host", "Create high-priority alert", "Notify database admin"],
  phishing: ["Quarantine email artifacts", "Notify analysts", "Start user awareness workflow"],
  malware: ["Isolate endpoint", "Trigger malware scan", "Notify incident commander"],
  ddos: ["Enable rate limiting", "Block abusive IP ranges", "Escalate to network team"],
};

export default function PlaybooksManagement() {
  const { user } = useAuth();
  const isProd = import.meta.env.PROD;
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingPlaybook, setEditingPlaybook] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    incidentType: "",
    enabled: true,
  });

  const playbooksQuery = trpc.automation.playbooks.list.useQuery();
  const createPlaybookMutation = trpc.automation.playbooks.create.useMutation();
  const updatePlaybookMutation = trpc.automation.playbooks.update.useMutation();
  const deletePlaybookMutation = trpc.automation.playbooks.delete.useMutation();
  const playbooks = playbooksQuery.data ?? [];
  const activePlaybooks = playbooks.filter((p: any) => p.enabled).length;
  const coveredTypes = new Set(playbooks.map((p: any) => p.incidentType)).size;

  const handleCreatePlaybook = async () => {
    try {
      const parsed = PlaybookFormSchema.safeParse(formData);
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "Invalid playbook form");
        return;
      }

      if (editingPlaybook) {
        await updatePlaybookMutation.mutateAsync({
          id: editingPlaybook.id,
          data: parsed.data,
        });
        toast.success("Playbook updated successfully");
      } else {
        await createPlaybookMutation.mutateAsync(parsed.data as any);
        toast.success("Playbook created successfully");
      }

      setIsDialogOpen(false);
      setEditingPlaybook(null);
      setFormData({
        name: "",
        description: "",
        incidentType: "",
        enabled: true,
      });

      playbooksQuery.refetch();
    } catch (error) {
      toast.error("Failed to save playbook");
      console.error(error);
    }
  };

  const handleDeletePlaybook = async (playbookId: number) => {
    if (!confirm("Are you sure you want to delete this playbook?")) return;

    try {
      await deletePlaybookMutation.mutateAsync(playbookId);
      toast.success("Playbook deleted successfully");
      playbooksQuery.refetch();
    } catch (error) {
      toast.error("Failed to delete playbook");
      console.error(error);
    }
  };

  const handleEditPlaybook = (playbook: any) => {
    setEditingPlaybook(playbook);
    setFormData({
      name: playbook.name,
      description: playbook.description || "",
      incidentType: playbook.incidentType,
      enabled: playbook.enabled,
    });
    setIsDialogOpen(true);
  };

  if (isProd && (!user || user.role !== "admin")) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-500" />
              Access Denied
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Only administrators can manage response playbooks.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Response Playbooks</h1>
          <p className="text-muted-foreground mt-2">
            Create predefined action sequences for common incident types
          </p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => {
              setEditingPlaybook(null);
              setFormData({
                name: "",
                description: "",
                incidentType: "",
                enabled: true,
              });
            }}>
              <Plus className="mr-2 h-4 w-4" />
              Create Playbook
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingPlaybook ? "Edit Playbook" : "Create New Playbook"}</DialogTitle>
              <DialogDescription>
                Define a sequence of automated actions for incident response
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Playbook Name</Label>
                <Input
                  id="name"
                  placeholder="e.g., Brute Force Response"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="incidentType">Incident Type</Label>
                <Select
                  value={formData.incidentType}
                  onValueChange={(value) => setFormData({ ...formData, incidentType: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select incident type" />
                  </SelectTrigger>
                  <SelectContent>
                    {INCIDENT_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type.replace("-", " ").toUpperCase()}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  placeholder="Describe the playbook and its actions..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="space-y-2 rounded-md border p-3 bg-muted/40">
                <Label>Visual Flow (Preview)</Label>
                <div className="space-y-2 text-sm">
                  {(PLAYBOOK_PREVIEW_STEPS[formData.incidentType] ?? [
                    "Detect matching incident",
                    "Notify analyst",
                    "Request manual review",
                  ]).map((step, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Badge variant="outline">{idx + 1}</Badge>
                      <span>{step}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <Button onClick={handleCreatePlaybook} disabled={createPlaybookMutation.isPending || updatePlaybookMutation.isPending}>
                  {editingPlaybook ? "Update Playbook" : "Create Playbook"}
                </Button>
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Card>
          <CardContent className="pt-5 pb-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Total playbooks</p>
              <p className="text-2xl font-semibold">{playbooks.length}</p>
            </div>
            <Activity className="h-5 w-5 text-blue-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Active playbooks</p>
              <p className="text-2xl font-semibold">{activePlaybooks}</p>
            </div>
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Incident types covered</p>
              <p className="text-2xl font-semibold">{coveredTypes}</p>
            </div>
            <Route className="h-5 w-5 text-violet-600" />
          </CardContent>
        </Card>
      </div>

      {playbooksQuery.isLoading ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">Loading playbooks...</p>
          </CardContent>
        </Card>
      ) : playbooksQuery.data && playbooksQuery.data.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {playbooksQuery.data.map((playbook: any) => (
            <Card key={playbook.id} className="flex flex-col border-l-4 border-l-violet-500/50">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <CardTitle className="text-lg">{playbook.name}</CardTitle>
                    <Badge className="mt-2" variant={playbook.enabled ? "default" : "secondary"}>
                      {playbook.enabled ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleEditPlaybook(playbook)}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeletePlaybook(playbook.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex-1">
                <div className="space-y-2">
                  <div>
                    <span className="text-sm font-semibold">Type:</span>
                    <span className="ml-2 text-sm">
                      {playbook.incidentType.replace("-", " ").toUpperCase()}
                    </span>
                  </div>
                  {playbook.description && (
                    <p className="text-sm text-muted-foreground">{playbook.description}</p>
                  )}
                </div>
              </CardContent>
              <div className="border-t p-4">
                <Button size="sm" variant="outline" className="w-full">
                  <Settings className="mr-2 h-4 w-4" />
                  Configure Actions
                </Button>
                <p className="text-[11px] text-muted-foreground mt-2">
                  Execution flow is generated from incident type mapping and automation rules.
                </p>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">No playbooks created yet. Create your first playbook to get started.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
