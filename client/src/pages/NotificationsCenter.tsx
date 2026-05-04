import { useState, useEffect } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Bell, Settings } from "lucide-react";
import { toast } from "sonner";

export default function NotificationsCenter() {
  const { user } = useAuth();
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);
  const [preferences, setPreferences] = useState<any>(null);

  const notificationsQuery = trpc.automation.notifications.list.useQuery();
  const preferencesQuery = trpc.automation.notifications.getPreferences.useQuery();
  const updatePreferencesMutation = trpc.automation.notifications.updatePreferences.useMutation();

  useEffect(() => {
    if (preferencesQuery.data) {
      setPreferences(preferencesQuery.data);
    }
  }, [preferencesQuery.data]);

  const handleUpdatePreferences = async () => {
    try {
      await updatePreferencesMutation.mutateAsync(preferences);
      toast.success("Notification preferences updated");
      setIsPreferencesOpen(false);
      preferencesQuery.refetch();
    } catch (error) {
      toast.error("Failed to update preferences");
      console.error(error);
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "critical_incident":
        return "🔴";
      case "escalation":
        return "⬆️";
      case "status_change":
        return "🔄";
      case "rule_triggered":
        return "⚙️";
      default:
        return "📬";
    }
  };

  const getNotificationColor = (type: string) => {
    switch (type) {
      case "critical_incident":
        return "destructive";
      case "escalation":
        return "default";
      case "status_change":
        return "secondary";
      case "rule_triggered":
        return "outline";
      default:
        return "secondary";
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Notifications Center</h1>
          <p className="text-muted-foreground mt-2">
            View your notification history and manage preferences
          </p>
        </div>
        <Dialog open={isPreferencesOpen} onOpenChange={setIsPreferencesOpen}>
          <DialogTrigger asChild>
            <Button variant="outline">
              <Settings className="mr-2 h-4 w-4" />
              Preferences
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Notification Preferences</DialogTitle>
              <DialogDescription>
                Customize how and when you receive notifications
              </DialogDescription>
            </DialogHeader>

            {preferences && (
              <div className="space-y-6">
                <div className="space-y-4">
                  <h3 className="font-semibold">Notification Channels</h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="email">Email Notifications</Label>
                      <Switch
                        id="email"
                        checked={preferences.emailNotifications || false}
                        onCheckedChange={(checked) =>
                          setPreferences({ ...preferences, emailNotifications: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="inapp">In-App Notifications</Label>
                      <Switch
                        id="inapp"
                        checked={preferences.inAppNotifications || false}
                        onCheckedChange={(checked) =>
                          setPreferences({ ...preferences, inAppNotifications: checked })
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="font-semibold">Severity Levels</h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="critical">Critical Incidents</Label>
                      <Switch
                        id="critical"
                        checked={preferences.notifyOnCritical !== false}
                        onCheckedChange={(checked) =>
                          setPreferences({ ...preferences, notifyOnCritical: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="high">High Severity</Label>
                      <Switch
                        id="high"
                        checked={preferences.notifyOnHigh !== false}
                        onCheckedChange={(checked) =>
                          setPreferences({ ...preferences, notifyOnHigh: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="medium">Medium Severity</Label>
                      <Switch
                        id="medium"
                        checked={preferences.notifyOnMedium || false}
                        onCheckedChange={(checked) =>
                          setPreferences({ ...preferences, notifyOnMedium: checked })
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="font-semibold">Event Types</h3>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="status">Status Changes</Label>
                      <Switch
                        id="status"
                        checked={preferences.notifyOnStatusChange !== false}
                        onCheckedChange={(checked) =>
                          setPreferences({ ...preferences, notifyOnStatusChange: checked })
                        }
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="escalation">Escalations</Label>
                      <Switch
                        id="escalation"
                        checked={preferences.notifyOnEscalation !== false}
                        onCheckedChange={(checked) =>
                          setPreferences({ ...preferences, notifyOnEscalation: checked })
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="font-semibold">Quiet Hours</h3>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="quiet">Enable Quiet Hours</Label>
                    <Switch
                      id="quiet"
                      checked={preferences.quietHoursEnabled || false}
                      onCheckedChange={(checked) =>
                        setPreferences({ ...preferences, quietHoursEnabled: checked })
                      }
                    />
                  </div>
                  {preferences.quietHoursEnabled && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label htmlFor="start">Start Time</Label>
                        <Input
                          id="start"
                          type="time"
                          value={preferences.quietHoursStart || "22:00"}
                          onChange={(e) =>
                            setPreferences({ ...preferences, quietHoursStart: e.target.value })
                          }
                        />
                      </div>
                      <div>
                        <Label htmlFor="end">End Time</Label>
                        <Input
                          id="end"
                          type="time"
                          value={preferences.quietHoursEnd || "08:00"}
                          onChange={(e) =>
                            setPreferences({ ...preferences, quietHoursEnd: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <Button onClick={handleUpdatePreferences} disabled={updatePreferencesMutation.isPending}>
                    Save Preferences
                  </Button>
                  <Button variant="outline" onClick={() => setIsPreferencesOpen(false)}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>

      {notificationsQuery.isLoading ? (
        <div className="text-center py-12">
          <p className="text-muted-foreground">Loading notifications...</p>
        </div>
      ) : notificationsQuery.data && notificationsQuery.data.length > 0 ? (
        <div className="space-y-2">
          {notificationsQuery.data.map((notification: any) => (
            <Card key={notification.id} className="hover:bg-accent/50 transition">
              <CardContent className="py-4">
                <div className="flex items-start gap-4">
                  <div className="text-2xl">{getNotificationIcon(notification.notificationType)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold">{notification.subject}</h3>
                      <Badge variant={getNotificationColor(notification.notificationType)}>
                        {notification.notificationType.replace(/_/g, " ").toUpperCase()}
                      </Badge>
                      {notification.status === "sent" && (
                        <Badge variant="outline">Sent</Badge>
                      )}
                      {notification.status === "failed" && (
                        <Badge variant="destructive">Failed</Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                      {notification.content}
                    </p>
                    <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                      <span>
                        {new Date(notification.createdAt).toLocaleString()}
                      </span>
                      {notification.channel && (
                        <span className="capitalize">{notification.channel}</span>
                      )}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <Bell className="mx-auto h-12 w-12 text-muted-foreground mb-4 opacity-50" />
            <p className="text-muted-foreground">No notifications yet. You'll see them here when incidents are detected.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
