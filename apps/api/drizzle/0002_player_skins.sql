CREATE TABLE "player_skins" (
	"player_id" uuid NOT NULL,
	"skin" text NOT NULL,
	"selected" boolean DEFAULT false NOT NULL,
	"unlocked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "player_skins_player_id_skin_pk" PRIMARY KEY("player_id","skin")
);
--> statement-breakpoint
ALTER TABLE "runs" DROP CONSTRAINT "runs_mode";--> statement-breakpoint
ALTER TABLE "player_skins" ADD CONSTRAINT "player_skins_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "player_skins_selected" ON "player_skins" USING btree ("player_id") WHERE "player_skins"."selected";--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_mode" CHECK ("runs"."mode" in ('infinite', 'daily', 'challenge', 'offline'));