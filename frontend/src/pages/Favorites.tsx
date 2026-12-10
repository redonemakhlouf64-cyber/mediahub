import { useState } from "react";
import { TOOLS, getTool } from "../registry/tools";
import { ToolCard } from "../components/Bits";
import { getFavorites, toggleFavorite } from "../lib/storage";

export function Favorites() {
  const [favorites, setFavorites] = useState(getFavorites());
  const tools = favorites.map((id) => getTool(id)).filter(Boolean);

  return (
    <div>
      <div className="page-head">
        <h1>Favorites</h1>
        <p>Your pinned tools. Stored locally — clearing site data resets this list.</p>
      </div>
      {tools.length === 0 ? (
        <div className="empty">
          No favorites yet. Star tools in the catalog to pin them here ({TOOLS.length}{" "}
          available).
        </div>
      ) : (
        <div className="grid grid-4">
          {tools.map((t) => (
            <ToolCard
              key={t!.id}
              tool={t!}
              favorite
              onToggleFavorite={(id) => {
                toggleFavorite(id);
                setFavorites(getFavorites());
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
