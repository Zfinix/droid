package dev.aster.probe

import dev.aster.probe.ui.Piece
import dev.aster.probe.ui.groupTurns
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class GroupTurnsTest {

    private fun call(tool: String) = Entry.Call(0, tool, "", null, 10, Entry.Status.OK, "", "")

    @Test
    fun `notes between steps fold into one thought and the last message is the answer`() {
        val pieces = groupTurns(
            listOf(
                Entry.Turn(0, 1),
                Entry.Message(0, "Set an alarm", agent = false),
                call("open"),
                Entry.Message(0, "Clock is open.", agent = true),
                call("map"),
                Entry.Message(0, "Tapping add.", agent = true),
                call("tap"),
                Entry.Message(0, "Done.", agent = true),
            ),
        )
        assertEquals(4, pieces.size)
        val chain = pieces[2] as Piece.Chain
        assertEquals(3, chain.calls.size)
        assertEquals("Clock is open.\n\nTapping add.", chain.thought)
        assertEquals("Done.", ((pieces[3] as Piece.One).entry as Entry.Message).text)
    }

    @Test
    fun `a turn without steps keeps its reply as a bubble`() {
        val pieces = groupTurns(
            listOf(
                Entry.Message(0, "Hi", agent = false),
                Entry.Message(0, "Hello", agent = true),
            ),
        )
        assertEquals(2, pieces.size)
        assertTrue(pieces.none { it is Piece.Chain })
    }
}
