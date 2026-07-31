'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Upload } from '@/components/ui/upload'
import { Button, Field, Panel, Select, TextArea, TextInput } from '@/components/gvac/controls'
import { ConfirmDialog } from '@/components/gvac/confirm-dialog'
import { ResourceList } from '@/components/gvac/resource-list'
import { createResource, deleteResource, listCourseResources } from '@/actions/gvac-faculty'
import type { GvacCourse, GvacResource, GvacResourceType } from '@/types/gvac'
import { Plus, X } from 'lucide-react'

const TYPES: { value: GvacResourceType; label: string }[] = [
  { value: 'pdf', label: 'PDF document' },
  { value: 'ppt', label: 'Presentation' },
  { value: 'video', label: 'Video' },
  { value: 'link', label: 'External link' },
]

export function FacultyResourcesClient({
  courses,
  initialResources,
}: {
  courses: GvacCourse[]
  initialResources: GvacResource[]
}) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [resources, setResources] = useState<GvacResource[]>(initialResources)
  const [formOpen, setFormOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<GvacResource | null>(null)
  const [working, setWorking] = useState(false)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [type, setType] = useState<GvacResourceType>('pdf')
  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [fileId, setFileId] = useState<string | null>(null)
  const [externalLink, setExternalLink] = useState('')

  const isLinkType = type === 'link' || type === 'video'

  const refresh = async (id = courseId) => setResources(await listCourseResources(id))

  useEffect(() => {
    if (courseId) refresh(courseId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId])

  const reset = () => {
    setTitle('')
    setDescription('')
    setFileUrl(null)
    setFileId(null)
    setExternalLink('')
    setFormOpen(false)
  }

  const handleCreate = async () => {
    setWorking(true)
    const result = await createResource({
      courseId,
      title,
      description,
      resourceType: type,
      fileUrl,
      fileId,
      externalLink: externalLink || null,
    })
    setWorking(false)

    if (!result.success) return toast.error(result.error)
    toast.success('Resource published — students have been notified')
    reset()
    refresh()
  }

  const handleDelete = async () => {
    if (!pendingDelete) return
    setWorking(true)
    const result = await deleteResource(pendingDelete.id, courseId)
    setWorking(false)
    setPendingDelete(null)

    if (!result.success) return toast.error(result.error)
    toast.success('Resource deleted')
    refresh()
  }

  return (
    <div className="space-y-4">
      <Panel
        title="Course"
        description="Resources are visible only to students allocated to the selected course"
        action={
          <Button size="sm" icon={formOpen ? X : Plus} variant={formOpen ? 'secondary' : 'primary'} onClick={() => setFormOpen((v) => !v)}>
            {formOpen ? 'Cancel' : 'Add Resource'}
          </Button>
        }
      >
        <Select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          aria-label="Course"
          options={courses.map((c) => ({ value: c.id, label: `${c.code} — ${c.title}` }))}
        />

        {formOpen && (
          <div className="mt-4 pt-4 border-t border-[hsl(var(--border)/0.4)] space-y-3 animate-fade-in">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Title" required>
                <TextInput
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Module 2 — Slides"
                  maxLength={140}
                />
              </Field>
              <Field label="Type" required>
                <Select
                  value={type}
                  onChange={(e) => setType(e.target.value as GvacResourceType)}
                  options={TYPES}
                />
              </Field>
            </div>

            <Field label="Description">
              <TextArea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What this covers, and anything students should read first."
                rows={2}
                maxLength={500}
              />
            </Field>

            {isLinkType ? (
              <Field
                label={type === 'video' ? 'Video URL' : 'Link URL'}
                required
                hint="YouTube, Drive, or any URL your students can open."
              >
                <TextInput
                  type="url"
                  value={externalLink}
                  onChange={(e) => setExternalLink(e.target.value)}
                  placeholder="https://"
                />
              </Field>
            ) : (
              <Field label="File" required hint="PDF or presentation, up to the platform upload limit.">
                <Upload
                  folder="gvac-resources"
                  compact
                  accept="application/pdf,image/jpeg,image/png,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  onComplete={(result) => {
                    setFileUrl(result.url)
                    setFileId(result.fileId)
                    toast.success('File uploaded')
                  }}
                />
              </Field>
            )}

            <Button
              className="w-full"
              loading={working}
              disabled={!title.trim() || (isLinkType ? !externalLink.trim() : !fileUrl)}
              onClick={handleCreate}
            >
              Publish Resource
            </Button>
          </div>
        )}
      </Panel>

      <ResourceList
        resources={resources}
        onDelete={setPendingDelete}
        emptyTitle="No resources published"
        emptyDescription="Add slides, notes, recordings or links — allocated students are notified automatically."
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this resource?"
        description={`“${pendingDelete?.title}” will be removed for every student on this course. This cannot be undone.`}
        confirmLabel="Delete"
        tone="danger"
        loading={working}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
