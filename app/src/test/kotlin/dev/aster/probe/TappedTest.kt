package dev.aster.probe

import org.junit.Assert.assertEquals
import org.junit.Test

class TappedTest {

    @Test
    fun `a tap by number reads as the label it pressed`() {
        val out = "stdout:\nreceipt: posted (\"Delete\")\nchanged: +10 -29 pkg=com.google.android.deskclock"
        assertEquals("Delete", Sessions.tapped("element 17", out))
    }

    @Test
    fun `a described element loses its brackets`() {
        val out = "receipt: posted ((Expand 7:30 AM alarm))\nchanged: +28 -14"
        assertEquals("Expand 7:30 AM alarm", Sessions.tapped("element 5", out))
    }

    @Test
    fun `a tap without a receipt keeps its number`() {
        assertEquals("element 4", Sessions.tapped("element 4", "changed: +0 -0"))
    }

    @Test
    fun `a tap by text is left alone`() {
        assertEquals("Search", Sessions.tapped("Search", "receipt: posted (\"Search\")"))
    }
}
