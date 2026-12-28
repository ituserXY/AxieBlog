<script setup lang="ts">
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
const editor = useEditor({
  extensions: [StarterKit],
  editorProps: { attributes: { 'aria-label': '临时草稿', role: 'textbox' } }
})
</script>
<template><EditorContent :editor="editor" /></template>
