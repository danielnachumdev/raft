import type { DeliveryMatrix, DeliveryPayload } from "./pushApi";

/** One surface group (events or inbox sources) × inbox / push checkboxes. */
export function DeliveryMatrixTable({
  title,
  surfaces,
  matrix,
  onToggle,
}: {
  title: string;
  surfaces: DeliveryPayload["surfaces"];
  matrix: DeliveryMatrix;
  onToggle: (id: string, channel: "inbox" | "push") => void;
}) {
  if (!surfaces.length) return null;
  return (
    <table className="delivery-matrix__table">
      <thead>
        <tr>
          <th scope="col">{title}</th>
          <th scope="col">Inbox</th>
          <th scope="col">Push</th>
        </tr>
      </thead>
      <tbody>
        {surfaces.map((surface) => {
          const row = matrix[surface.id] || { inbox: true, push: false };
          return (
            <tr key={surface.id}>
              <th scope="row">{surface.label}</th>
              <td>
                <input
                  type="checkbox"
                  checked={row.inbox}
                  aria-label={`${surface.label} inbox`}
                  onChange={() => onToggle(surface.id, "inbox")}
                />
              </td>
              <td>
                <input
                  type="checkbox"
                  checked={row.push}
                  aria-label={`${surface.label} push`}
                  onChange={() => onToggle(surface.id, "push")}
                />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
