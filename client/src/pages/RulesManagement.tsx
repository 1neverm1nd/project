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
import { AlertCircle, Plus, Edit2, Trash2, Play, ShieldCheck, Activity, Gauge } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

const RuleActionSchema = z.object({
  type: z.enum(["block_ip", "notify", "escalate", "update_status", "create_ticket"]),
  params: z.record(z.string(), z.any()),
});

const RuleFormSchema = z.object({
  name: z.string().min(1, "Rule name is required"),
  description: z.string().optional(),
  enabled: z.boolean(),
  priority: z.number().min(0).max(100),
  conditions: z.record(z.string(), z.any()),
  actions: z.array(RuleActionSchema),
});

export default function RulesManagement() {
  const { user } = useAuth();
  const isProd = import.meta.env.PROD;
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    enabled: true,
    priority: 0,
    conditions: { minSeverity: "high", incidentTypes: [] },
    actions: [] as any[],
  });

  const rulesQuery = trpc.automation.rules.list.useQuery();
  const createRuleMutation = trpc.automation.rules.create.useMutation();
  const updateRuleMutation = trpc.automation.rules.update.useMutation();
  const deleteRuleMutation = trpc.automation.rules.delete.useMutation();
  const rules = rulesQuery.data ?? [];
  const enabledRules = rules.filter((r: any) => r.enabled).length;
  const avgPriority = rules.length
    ? Math.round(
        rules.reduce((acc: number, r: any) => acc + (r.priority || 0), 0) /
          rules.length,
      )
    : 0;

  const handleCreateRule = async () => {
    try {
      const parsed = RuleFormSchema.safeParse(formData);
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "Invalid rule form");
        return;
      }

      if (editingRule) {
        await updateRuleMutation.mutateAsync({
          id: editingRule.id,
          data: parsed.data,
        });
        toast.success("Rule updated successfully");
      } else {
        await createRuleMutation.mutateAsync(parsed.data as any);
        toast.success("Rule created successfully");
      }

      setIsDialogOpen(false);
      setEditingRule(null);
      setFormData({
        name: "",
        description: "",
        enabled: true,
        priority: 0,
        conditions: { minSeverity: "high", incidentTypes: [] },
        actions: [],
      });

      rulesQuery.refetch();
    } catch (error) {
      toast.error("Failed to save rule");
      console.error(error);
    }
  };

  const handleDeleteRule = async (ruleId: number) => {
    if (!confirm("Are you sure you want to delete this rule?")) return;

    try {
      await deleteRuleMutation.mutateAsync(ruleId);
      toast.success("Rule deleted successfully");
      rulesQuery.refetch();
    } catch (error) {
      toast.error("Failed to delete rule");
      console.error(error);
    }
  };

  const handleEditRule = (rule: any) => {
    setEditingRule(rule);
    setFormData({
      name: rule.name,
      description: rule.description || "",
      enabled: rule.enabled,
      priority: rule.priority || 0,
      conditions: rule.conditions ? JSON.parse(rule.conditions) : {},
      actions: rule.actions ? JSON.parse(rule.actions) : [],
    });
    setIsDialogOpen(true);
  };

  const handleAddAction = () => {
    setFormData({
      ...formData,
      actions: [...formData.actions, { type: "block_ip", params: {} }],
    });
  };

  const handleRemoveAction = (index: number) => {
    setFormData({
      ...formData,
      actions: formData.actions.filter((_, i) => i !== index),
    });
  };

  const handleUpdateAction = (index: number, field: string, value: any) => {
    const updatedActions = [...formData.actions];
    updatedActions[index] = { ...updatedActions[index], [field]: value };
    setFormData({ ...formData, actions: updatedActions });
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
              Only administrators can manage response rules.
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
          <h1 className="text-3xl font-bold">Response Rules Management</h1>
          <p className="text-muted-foreground mt-2">
            Configure automated actions based on incident patterns and severity
          </p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={() => {
              setEditingRule(null);
              setFormData({
                name: "",
                description: "",
                enabled: true,
                priority: 0,
                conditions: { minSeverity: "high", incidentTypes: [] },
                actions: [],
              });
            }}>
              <Plus className="mr-2 h-4 w-4" />
              Create Rule
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingRule ? "Edit Rule" : "Create New Rule"}</DialogTitle>
              <DialogDescription>
                Define conditions and actions for automated incident response
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Rule Name</Label>
                <Input
                  id="name"
                  placeholder="e.g., Block High-Severity Brute Force"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  placeholder="Describe what this rule does..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="priority">Priority</Label>
                  <Input
                    id="priority"
                    type="number"
                    min="0"
                    max="100"
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="severity">Minimum Severity</Label>
                  <Select
                    value={formData.conditions.minSeverity || "high"}
                    onValueChange={(value) =>
                      setFormData({
                        ...formData,
                        conditions: { ...formData.conditions, minSeverity: value },
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label>Actions</Label>
                  <Button size="sm" variant="outline" onClick={handleAddAction}>
                    <Plus className="mr-1 h-3 w-3" />
                    Add Action
                  </Button>
                </div>

                <div className="space-y-2">
                  {formData.actions.map((action, index) => (
                    <div key={index} className="flex gap-2 items-end">
                      <div className="flex-1 space-y-1">
                        <Select
                          value={action.type}
                          onValueChange={(value) => handleUpdateAction(index, "type", value)}
                        >
                          <SelectTrigger className="h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="block_ip">Block IP</SelectItem>
                            <SelectItem value="notify">Notify Analysts</SelectItem>
                            <SelectItem value="escalate">Escalate</SelectItem>
                            <SelectItem value="update_status">Update Status</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRemoveAction(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <Button onClick={handleCreateRule} disabled={createRuleMutation.isPending || updateRuleMutation.isPending}>
                  {editingRule ? "Update Rule" : "Create Rule"}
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
              <p className="text-xs text-muted-foreground">Total rules</p>
              <p className="text-2xl font-semibold">{rules.length}</p>
            </div>
            <Activity className="h-5 w-5 text-blue-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Enabled rules</p>
              <p className="text-2xl font-semibold">{enabledRules}</p>
            </div>
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Average priority</p>
              <p className="text-2xl font-semibold">{avgPriority}</p>
            </div>
            <Gauge className="h-5 w-5 text-amber-600" />
          </CardContent>
        </Card>
      </div>

      {rulesQuery.isLoading ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">Loading rules...</p>
          </CardContent>
        </Card>
      ) : rulesQuery.data && rulesQuery.data.length > 0 ? (
        <div className="grid gap-4">
          {rulesQuery.data.map((rule: any) => (
            <Card key={rule.id} className="border-l-4 border-l-blue-500/60">
              <CardHeader>
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <CardTitle className="flex items-center gap-2">
                      {rule.name}
                      <Badge variant={rule.enabled ? "default" : "secondary"}>
                        {rule.enabled ? "Enabled" : "Disabled"}
                      </Badge>
                    </CardTitle>
                    <CardDescription>{rule.description}</CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleEditRule(rule)}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDeleteRule(rule.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="font-semibold">Priority:</span>
                    <span className="ml-2">{rule.priority || 0}</span>
                  </div>
                  <div>
                    <span className="font-semibold">Conditions:</span>
                    <span className="ml-2">
                      {rule.conditions ? JSON.parse(rule.conditions).minSeverity : "N/A"}
                    </span>
                  </div>
                </div>
                <div className="mt-4 h-px bg-gradient-to-r from-border via-border/40 to-transparent" />
                <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                  <Play className="h-3.5 w-3.5" />
                  Rule evaluates incoming incidents and triggers mapped actions automatically.
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">No rules created yet. Create your first rule to get started.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
