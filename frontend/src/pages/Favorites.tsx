import { useState } from "react";
import { TOOLS, getTool } from "../registry/tools";
import { ToolCard } from "../components/Bits";
import { getFavorites, toggleFavorite } from "../lib/storage";
import { useT } from "../i18n";

export function Favorites() {
  const t = useT();
  const [favorites, setFavorites] = useState(getFavorites());
  const tools = favorites.map((id) => getTool(id)).filter(Boolean);

  return (
    <div>
      <div className="page-head">
        <h1>{t("page.favorites")}</h1>
        <p>{t("fav.sub")}</p>
      </div>
      {tools.length === 0 ? (
        <div className="empty">{t("fav.empty", { n: TOOLS.length })}</div>
      ) : (
        <div className="grid grid-4">
          {tools.map((tool) => (
            <ToolCard
              key={tool!.id}
              tool={tool!}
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
