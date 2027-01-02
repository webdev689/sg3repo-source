-- What AI commanders, their Unions and the galaxy have learned, one row each: 'p12' is a commander, 'u' and a tag a
-- Union, 'war' the galaxy, and 'lattice' the Lattice once it is let learn. `hour` is how far they have lived, in hours
-- since 1970, and `through` the last of their mission reports they took in. The body stands last: SQLite then reads
-- the rest of a row without the pages it fills. Only the minds' own turn writes here, and the stamp on 'war' is its
-- one guard: two turns at once keep one.
CREATE TABLE command_minds (
  who TEXT PRIMARY KEY,
  hour INTEGER NOT NULL,
  through INTEGER NOT NULL DEFAULT 0,
  stamp TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '{}',
  body TEXT NOT NULL
);
INSERT INTO command_minds (who, body, hour) VALUES ('war', 'born', 0);

-- Whom a commander is to forget. A deleted account stands here by its id, at nought, until the next turn puts the
-- number a mind knows it by in its place. No foreign key may hold it. Only commanders who have met them are told, as
-- numbers are few and a player who stays can have the same one. So is whoever is on a mission, which may bring them
-- home: its flight names one player and a company, and whoever deletes their account has left their company by then.
CREATE TABLE command_forgotten (
  who TEXT NOT NULL,
  person TEXT NOT NULL,
  at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (who, person)
);
CREATE TRIGGER forget_player BEFORE DELETE ON accounts BEGIN
  INSERT OR IGNORE INTO command_forgotten (who, person)
    SELECT pilot, OLD.id FROM command_contacts WHERE account_id = OLD.id
    UNION SELECT value, OLD.id FROM command_flights, json_each(command_flights.pilots);
END;
-- The turn asks which contacts have gone unseen for 180 days.
CREATE INDEX command_contact_seen ON command_contacts (seen);

-- A report also says what its player had agreed to fly, once it has settled that plan: the next plan they make takes
-- its place on the contact, which can be before the minds hear of the flight. Of two flights the first one settles it,
-- even where it is paid last.
CREATE TRIGGER settle_agreement AFTER UPDATE OF flown_at ON command_contacts WHEN NEW.flown_at IS NOT NULL BEGIN
  UPDATE command_actions
    SET episode = iif(at = NEW.flown_at, json_set(episode, '$.agreed', json_extract(NEW.agreement, '$.difficulty')),
      json_remove(episode, '$.agreed'))
    WHERE account_id = NEW.account_id AND pilot = NEW.pilot AND at IN (NEW.flown_at, OLD.flown_at);
END;

-- The same trigger with one term more: a flight also moves trust a quarter of the way to how far the commander's own
-- mind now counts on this player, by eight at most, and only where it has seen them there. An older report says
-- nothing. A contact who is blocked is let be, but for one thing: where the two of them were out for the first time in
-- 180 days, the day they are forgotten would already be past, and the commander would know them for good. And the mind
-- that came home stands in the one report it is read from, not in each player's own as well.
DROP TRIGGER record_comrade;
CREATE TRIGGER record_comrade AFTER INSERT ON command_actions BEGIN
  INSERT INTO command_debriefs (receipt, pilot)
    VALUES (NEW.receipt, NEW.pilot) ON CONFLICT (receipt, pilot) DO NOTHING;
  INSERT INTO command_sorties (receipt, pilot, at, won, result)
    SELECT NEW.receipt, NEW.pilot, NEW.at, NEW.won, json_extract(NEW.episode,'$.result')
    WHERE changes() = 1;
  INSERT INTO command_contacts (account_id, pilot)
    VALUES (NEW.account_id, NEW.pilot) ON CONFLICT (account_id, pilot) DO NOTHING;
  UPDATE command_contacts SET seen = NEW.at
    WHERE account_id = NEW.account_id AND pilot = NEW.pilot AND bond = 'blocked' AND seen <= NEW.at - 180 * 86400000;

  UPDATE command_contacts SET
    history = history + 1,
    memory = iif(NEW.at >= seen, NEW.memory, memory),
    seen = max(seen, NEW.at),
    trust = min(100, max(0, 50 + (trust - 50) * max(0, 1 - max(0, NEW.at - seen) / (365.0 * 86400000))
      + coalesce(json_extract(NEW.episode,'$.trust'),0) * max(0, 1 - max(0, seen - NEW.at) / (365.0 * 86400000))
      + coalesce(iif(NEW.at >= seen, max(-8, min(8, (json_extract(NEW.episode,'$.expects')
        - (50 + (trust - 50) * max(0, 1 - max(0, NEW.at - seen) / (365.0 * 86400000)))) / 4.0)), 0), 0))),
    respect = min(100, max(0, 50 + (respect - 50) * max(0, 1 - max(0, NEW.at - seen) / (730.0 * 86400000))
      + coalesce(json_extract(NEW.episode,'$.respect'),0) * max(0, 1 - max(0, seen - NEW.at) / (730.0 * 86400000)))),
    resentment = min(100, max(0, resentment * max(0, 1 - max(0, NEW.at - seen) / (45.0 * 86400000))
      + coalesce(json_extract(NEW.episode,'$.resentment'),0) * max(0, 1 - max(0, seen - NEW.at) / (45.0 * 86400000)))),
    episodes = (
      SELECT json_group_array(json_object('at', moment, 'text', line, 'weight', weight)) FROM (
        SELECT moment, line, weight FROM (
          SELECT moment, line, weight, row_number() OVER (ORDER BY moment DESC, line) AS recent FROM (
            SELECT max(json_extract(value,'$.at')) AS moment, json_extract(value,'$.text') AS line,
              max(json_extract(value,'$.weight')) AS weight
            FROM json_each(json_insert(episodes, '$[#]', json_object(
              'at',NEW.at,'text',NEW.memory,'weight',coalesce(json_extract(NEW.episode,'$.weight'),35))))
            GROUP BY line
          )
        )
        ORDER BY (recent <= 2) DESC, moment + weight * 5 * 86400000 DESC, moment DESC, line LIMIT 8
      )
    )
  WHERE account_id = NEW.account_id AND pilot = NEW.pilot AND bond != 'blocked';
  UPDATE command_actions SET episode = json_remove(episode, '$.result.payment.life') WHERE rowid = NEW.rowid;
END;
