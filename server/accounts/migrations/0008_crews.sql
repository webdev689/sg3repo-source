-- Each commander's crew as Sol Court's desks write it (shared/crew/): its Starfarers, their gear, the vessel's stores,
-- what was bought and the Credits left. A crew hangs off its commander's save, so it goes when the commander does.
CREATE TABLE crews (
  account_id TEXT NOT NULL,
  game TEXT NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (account_id, game),
  FOREIGN KEY (account_id, game) REFERENCES saves (account_id, game) ON DELETE CASCADE
);
