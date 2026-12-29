import { PageColumn } from '@/shared/ui/page-column';
import { RoomListResults } from '@/views/room-list/ui/room-list-results';

export function RoomListView() {
  return (
    <PageColumn>
      <div className="flex flex-col gap-6 pb-6">
        <h1 className="text-3xl">방</h1>
        <div className="flex flex-col gap-3">
          <RoomListResults />
        </div>
      </div>
    </PageColumn>
  );
}
