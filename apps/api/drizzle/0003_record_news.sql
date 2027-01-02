CREATE TABLE "record_news" (
	"run_id" uuid PRIMARY KEY NOT NULL,
	"player_id" uuid NOT NULL,
	"rules_version" integer NOT NULL,
	"points" integer NOT NULL,
	"rank" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "record_news" ADD CONSTRAINT "record_news_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "record_news" ADD CONSTRAINT "record_news_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "record_news_recent" ON "record_news" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "record_news_player" ON "record_news" USING btree ("player_id");