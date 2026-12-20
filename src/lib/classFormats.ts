/* Kursformate, unverändert aus src/pages/Classes.tsx hierher verschoben (8.12.2026), damit /classes und /hyrox dieselben Daten zeigen.
   Beschreibungen aus src/lib/courseDescriptions.ts. Reihenfolge und Inhalt wie bisher auf /classes. */
import { Zap, Dumbbell, Flame, Trophy } from "lucide-react";
import { COURSE_SHORT_DESCRIPTIONS } from "@/lib/courseDescriptions";

export const CLASS_FORMATS = [
  { id: "01", name: "SKILL I", anchor: "skill-i", tag: "Build Your Base", level: "Level 01", icon: Zap, pillars: { power: 25, agility: 25, speed: 25, endurance: 25 }, desc: COURSE_SHORT_DESCRIPTIONS.SKILL_I, equipment: ["SkillRun", "SkillRow", "SkillSki", "SkillBike", "Kurzhanteln", "Kettlebells", "Slam Balls", "Medizinbälle", "Bodyweight"], tags: ["Power", "Agility", "Speed", "Endurance"] },
  { id: "02", name: "SKILL II", anchor: "skill-ii", tag: "Level Up", level: "Level 02", icon: Zap, pillars: { power: 30, agility: 20, speed: 25, endurance: 25 }, desc: COURSE_SHORT_DESCRIPTIONS.SKILL_II, equipment: ["SkillRun", "SkillRow", "SkillSki", "SkillBike", "Kurzhanteln", "Kettlebells", "Slam Balls", "Medizinbälle"], tags: ["Fast Transitions", "Strength", "Endurance", "Conditioning"] },
  { id: "03", name: "HYROX", anchor: "hyrox", tag: "Race Day Prep", level: "Level 02", icon: Trophy, pillars: { power: 25, agility: 0, speed: 25, endurance: 50 }, desc: COURSE_SHORT_DESCRIPTIONS.HYROX, equipment: ["Ski Erg", "Sled Push", "Sled Pull", "Wall Balls", "Rower", "Sandbags", "Kettlebells", "Running"], tags: ["Ski Erg", "Sled Push", "Sled Pull", "Wall Balls", "Rowing", "Running", "Sandbag Lunges"] },
  { id: "04", name: "RAW", anchor: "raw", tag: "Langhantel Training", level: "Level 02", icon: Dumbbell, pillars: { power: 50, agility: 0, speed: 25, endurance: 25 }, desc: COURSE_SHORT_DESCRIPTIONS.RAW, equipment: ["Langhantel", "Bumper Plates", "Squat Rack", "Kurzhanteln", "Kettlebells"], tags: ["Clean", "Squat", "Deadlift", "Press", "Power Clean", "Front Squat"] },
  { id: "05", name: "ATHX", anchor: "athx", tag: "Hybrid Competition", level: "Level 03", icon: Flame, pillars: { power: 30, agility: 15, speed: 25, endurance: 30 }, desc: COURSE_SHORT_DESCRIPTIONS.ATHX, equipment: ["Langhantel", "Bumper Plates", "Kettlebells", "Wall Balls", "Sandbags", "Sled", "Plyo Box", "Rower", "Ski Erg", "Kurzhanteln"], tags: ["Strength", "Endurance", "MetCon", "Barbell", "Ski Erg", "Sandbag"] },
];

export type ClassFormat = (typeof CLASS_FORMATS)[number];
/** Das HYROX-Format für die Landingpage /hyrox */
export const HYROX_FORMAT: ClassFormat = CLASS_FORMATS.find(f => f.anchor === "hyrox")!;
