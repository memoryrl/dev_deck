"use client"

import { useState } from "react"
import { CKEditor } from "@ckeditor/ckeditor5-react"
import {
  Autoformat,
  BlockQuote,
  Bold,
  ClassicEditor,
  Code,
  CodeBlock,
  Essentials,
  FileRepository,
  Heading,
  Image,
  ImageBlock,
  ImageCaption,
  ImageInline,
  ImageInsert,
  ImageInsertViaUrl,
  ImageResize,
  ImageStyle,
  ImageToolbar,
  ImageUpload,
  Indent,
  IndentBlock,
  Italic,
  Link,
  List,
  Paragraph,
  PasteFromOffice,
  Underline,
  Undo,
} from "ckeditor5"
import translations from "ckeditor5/translations/ko.js"
import { EditorImageUploadAdapter } from "@/components/editor/ckeditor-upload-adapter"
import { contentToEditorHtml } from "@/lib/content"
import { structurePastedClipboard } from "@/lib/editor/paste"
import "ckeditor5/ckeditor5.css"

type RichEditorClientProps = {
  name?: string
  defaultValue?: string
  placeholder?: string
  compact?: boolean
  /** 이미지 파일 업로드(로그인 필요). false면 이미지 주소로만 넣을 수 있다 */
  imageUpload?: boolean
  /** 마운트된 뒤 CKEditor 인스턴스를 밖으로 내보낸다 — AI 템플릿 삽입처럼
   *  부모가 나중에 editor.setData()로 본문을 채워야 할 때 쓴다. */
  onEditorReady?: (editor: ClassicEditor) => void
}

export function RichEditorClient({
  name = "content",
  defaultValue = "",
  placeholder = "본문을 입력하세요",
  compact = false,
  imageUpload = true,
  onEditorReady,
}: RichEditorClientProps) {
  const initialHtml = contentToEditorHtml(defaultValue)
  const [html, setHtml] = useState(initialHtml)

  return (
    <div className={compact ? "rich-editor rich-editor-compact" : "rich-editor"}>
      <input type="hidden" name={name} value={html} />
      <CKEditor
        editor={ClassicEditor}
        data={initialHtml}
        config={{
          licenseKey: "GPL",
          language: "ko",
          translations: [translations],
          placeholder,
          plugins: [
            Essentials,
            Paragraph,
            Heading,
            Bold,
            Italic,
            Underline,
            Code,
            CodeBlock,
            Link,
            List,
            Indent,
            IndentBlock,
            BlockQuote,
            Autoformat,
            PasteFromOffice,
            Undo,
            Image,
            ImageBlock,
            ImageInline,
            ImageCaption,
            ImageStyle,
            ImageToolbar,
            ImageResize,
            ImageInsertViaUrl,
            ...(imageUpload ? [FileRepository, ImageUpload, ImageInsert] : []),
          ],
          toolbar: {
            items: [
              "heading",
              "|",
              "bold",
              "italic",
              "underline",
              "code",
              "|",
              "link",
              "insertImage",
              "bulletedList",
              "numberedList",
              "outdent",
              "indent",
              "blockQuote",
              "codeBlock",
              "|",
              "undo",
              "redo",
            ],
            shouldNotGroupWhenFull: false,
          },
          image: {
            toolbar: [
              "imageStyle:inline",
              "imageStyle:block",
              "imageStyle:side",
              "|",
              "toggleImageCaption",
              "imageTextAlternative",
              "resizeImage",
            ],
          },
          indentBlock: {
            offset: 1.5,
            unit: "em",
          },
          heading: {
            options: [
              { model: "paragraph", title: "본문", class: "ck-heading_paragraph" },
              { model: "heading2", view: "h2", title: "제목", class: "ck-heading_heading2" },
              { model: "heading3", view: "h3", title: "소제목", class: "ck-heading_heading3" },
            ],
          },
        }}
        onReady={(editor) => {
          onEditorReady?.(editor)

          if (imageUpload) {
            editor.plugins.get("FileRepository").createUploadAdapter = (loader) =>
              new EditorImageUploadAdapter(loader)
          }

          editor.editing.view.document.on(
            "clipboardInput",
            (_event, data: { dataTransfer: { getData: (type: string) => string }; content?: unknown }) => {
              const converted = structurePastedClipboard(
                data.dataTransfer.getData("text/html") ?? "",
                data.dataTransfer.getData("text/plain") ?? ""
              )
              if (!converted) return
              data.content = editor.data.processor.toView(converted)
            },
            { priority: "high" }
          )
        }}
        onChange={(_event, editor) => {
          setHtml(editor.getData())
        }}
      />
    </div>
  )
}
