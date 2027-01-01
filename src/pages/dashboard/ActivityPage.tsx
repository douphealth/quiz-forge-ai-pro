import { ActivityFeed } from "@/components/analytics/ActivityFeed";

export default function ActivityPage() {
  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="font-display text-2xl font-bold">Activity Log</h1>
      <ActivityFeed />
    </div>
  );
}
