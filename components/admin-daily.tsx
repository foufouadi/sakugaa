"use client";

import { useEffect, useState } from "react";
import { Card, Facts, fmt, Nothing } from "@/components/admin-ui";
import { api, errorCode } from "@/lib/account";
import { reasons } from "@/lib/day-report";
import type { DailyReport } from "@/server/daily";

const dayName = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' });

/** Une carte par journée : ce que les gens ont fait, puis pourquoi les chiffres sont ce qu'ils sont. */
export function AdminDaily() {
    const [report, setReport] = useState<DailyReport | null>(null);
    const [failed, setFailed] = useState('');
    useEffect(() => {
        api<DailyReport>('admin/daily').then(setReport, error => setFailed(errorCode(error)));
    }, []);
    if (failed) return <Nothing>Impossible de charger le rapport ({failed}).</Nothing>;
    if (!report) return <p role="status" className="text-sm text-muted-foreground">Chargement…</p>;
    return (
        <>
            {report.problems.length > 0 && <Card title="Données illisibles" hint={report.problems.join(' ; ')} />}
            {report.days.map((day, index) => {
                const title = dayName.format(new Date(day.since * 1000));
                return (
                    <Card key={day.since} title={`${title[0]!.toUpperCase()}${title.slice(1)}`}>
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground">
                            {reasons(day, report.days[index + 1], report.frameLimit).map(text => <li key={text}>{text}</li>)}
                        </ul>
                        <Facts rows={[
                            ['Visites', fmt(day.visits)],
                            ['Ont accroché (3 clips ou une action)', fmt(day.hooked)],
                            ['Téléchargements · comparateur · favoris', `${fmt(day.downloads)} · ${fmt(day.compares)} · ${fmt(day.favorites)}`],
                            ['Recherches', fmt(day.searches)],
                            ['Comptes créés', fmt(day.accounts)],
                            ['Images fabriquées (un extrait vidéo en compte 8)', day.frames === null ? 'inconnu' : fmt(day.frames)],
                        ]} />
                    </Card>
                );
            })}
        </>
    );
}
