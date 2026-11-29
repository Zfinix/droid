package dev.aster.probe.ui

import dev.aster.probe.Entry

val logFilters = listOf("All", "Steps", "Errors", "Did nothing", "Messages")

/** What the chips and the search leave in: rules stay only when something follows them. */
fun filterLog(entries: List<Entry>, filter: String, query: String): List<Entry> {
    val q = query.trim()
    val kept = entries.filter { e ->
        val byFilter = when (filter) {
            "Steps" -> e is Entry.Call
            "Errors" -> (e is Entry.Call && e.status == Entry.Status.ERROR) || (e is Entry.Event && e.kind == Entry.EventKind.ERROR)
            "Did nothing" -> e is Entry.Call && e.status == Entry.Status.NO_CHANGE
            "Messages" -> e is Entry.Message || e is Entry.Event
            else -> true
        }
        (e is Entry.Turn || byFilter) && (q.isEmpty() || e is Entry.Turn || e.text.contains(q, true))
    }
    return kept.filterIndexed { i, e -> e !is Entry.Turn || kept.getOrNull(i + 1).let { it != null && it !is Entry.Turn } }
}

/** A run of calls shares one card; everything else stands alone. */
sealed class Piece {
    class One(val entry: Entry) : Piece()
    class Calls(val calls: List<Entry.Call>) : Piece()
    class Chain(val thought: String, val calls: List<Entry.Call>) : Piece()
}

/**
 * A turn as the chat shows it: the agent's notes between steps fold into one
 * thought, every step shares one card, and only what it said after its last
 * step stands as the answer.
 */
fun groupTurns(entries: List<Entry>): List<Piece> {
    val out = mutableListOf<Piece>()
    val calls = mutableListOf<Entry.Call>()
    val said = mutableListOf<Entry.Message>()
    val notes = StringBuilder()
    val rest = mutableListOf<Entry>()
    fun flush() {
        if (calls.isNotEmpty() || notes.isNotBlank()) out += Piece.Chain(notes.toString(), calls.toList())
        said.forEach { out += Piece.One(it) }
        rest.forEach { out += Piece.One(it) }
        calls.clear(); said.clear(); notes.clear(); rest.clear()
    }
    for (e in entries) {
        when {
            e is Entry.Turn || (e is Entry.Message && !e.agent) -> {
                flush()
                out += Piece.One(e)
            }
            e is Entry.Message -> said += e
            e is Entry.Call -> {
                said.forEach {
                    if (notes.isNotEmpty()) notes.append("\n\n")
                    notes.append(it.text.trim())
                }
                said.clear()
                calls += e
            }
            else -> rest += e
        }
    }
    flush()
    return out
}

fun groupCalls(entries: List<Entry>): List<Piece> {
    val out = mutableListOf<Piece>()
    var run = mutableListOf<Entry.Call>()
    for (e in entries) {
        if (e is Entry.Call) {
            run += e
        } else {
            if (run.isNotEmpty()) {
                out += Piece.Calls(run)
                run = mutableListOf()
            }
            out += Piece.One(e)
        }
    }
    if (run.isNotEmpty()) out += Piece.Calls(run)
    return out
}
