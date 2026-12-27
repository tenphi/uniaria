/**
 * `@uniaria/core/dom` — the in-house interaction layer and the DOM plumbing
 * both adapters share: the binder that writes part attributes without
 * re-rendering, part discovery for custom elements, and interactions.
 *
 * Built: the binder, part discovery, press (with long press and repeat
 * press), link opening, context menus, focus and focus-visible, hover,
 * the shared input-modality tracker, focus-within, focus scopes, the
 * focusable/tabbable rules, the live announcer, outside interaction, the
 * dismissable layer stack, persistent layers that stay live above it,
 * hiding everything outside a modal, scroll lock, focus restoration,
 * keeping focus through DOM moves, presence (enter and exit phases), drag,
 * reordering, moving, resizing, spans on tracks, a canvas's pan and zoom
 * and the
 * connections drawn on it, previewing an option before choosing it,
 * positioning (one
 * wrapper, by script or by the consumer's CSS anchor positioning), in-view
 * and truncation checks, page-wide settings (`configure`), owner and link lookup, form
 * resets once no listener can cancel them, pending actions, platform checks, and feature
 * detection with the development switch for fallbacks.
 *
 * Nothing here may touch `document` or `window` at module scope.
 */

export {
  announce,
  clearAnnouncer,
  destroyAnnouncer,
  hostAnnouncer,
  prepareAnnouncer,
} from './announcer';
export type {
  AnnounceOptions,
  AnnouncerMessage,
  Politeness,
} from './announcer';
export { createBinder } from './binder';
export { createHostBinder } from './host-binder';
export { isConsumedClick } from './consumed-click';
export { createContextMenu, createItemContextMenu } from './context-menu';
export type {
  ContextMenu,
  ContextMenuEvent,
  ContextMenuOptions,
  ItemContextMenu,
  ItemContextMenuOptions,
} from './context-menu';
export { isComposing, navigationIntentOf } from './events';
export { isDevelopment, isDevelopmentMode, warn } from '#dev';
export type { Binder, ItemTarget } from './binder';
export { noteServed } from './edited';
export { createFocus, createPressFocus } from './focus';
export type { FocusChangeHandler } from './focus-report';
export type { Focus, FocusOptions } from './focus';
export { createFocusScope } from './focus-scope';
export type { FocusScopeOptions } from './focus-scope';
export { createFocusWithin } from './focus-within';
export type { FocusWithin, FocusWithinOptions } from './focus-within';
export {
  firstFocusable,
  focusableWalker,
  holdsFocusable,
  isFocusable,
  isTabbable,
  lastFocusable,
} from './focusable';
export type { FocusableOptions } from './focusable';
export { hideOutside, keepVisible } from './hide-outside';
export type { HideOutsideOptions } from './hide-outside';
export { createHover, createItemHover } from './hover';
export type { Hover, HoverOptions, ItemHover, ItemHoverOptions } from './hover';
export {
  isFocusVisibleKey,
  modalityTracker,
  modalityTrackerFor,
} from './modality';
export type { Modality, ModalityEvent, ModalityTracker } from './modality';
export { interactOutside } from './interact-outside';
export type { InteractOutsideHandlers } from './interact-outside';
export { bindPersistentLayer, createLayer, isTopLayer } from './layers';
export { isInPersistentLayer } from './persistent-layer';
export { openLink } from './link';
export type { LinkModifiers } from './link';
export type { DismissReason, Layer, LayerOptions } from './layers';
export { provideOnParts, provideOwner, requestOwner } from './owner';
export type { PartProvision } from './owner';
export {
  isAndroid,
  isApple,
  isIOS,
  isIPhone,
  isMac,
  isWindows,
} from './platform';
export {
  ariaKeyshortcuts,
  formatShortcut,
  isTextEntry,
  matchesShortcut,
  shortcutLabel,
} from './shortcuts';
export type {
  ShortcutKeyName,
  ShortcutLabelOptions,
  ShortcutOptions,
  ShortcutTextOptions,
} from './shortcuts';
export {
  isShortcutScopeActive,
  listShortcuts,
  registerShortcut,
  setShortcutScope,
} from './shortcut-registry';
export type {
  ListShortcutsOptions,
  RegisteredShortcut,
  RegisterShortcutOptions,
  ShortcutHandler,
  ShortcutKeys,
  ShortcutRegistryOptions,
} from './shortcut-registry';
export { createPosition } from './position';
export { configure, getSettings } from './settings';
export type { Positioning, Settings } from './settings';
export type {
  AnchorPoint,
  PlacementSide,
  Position,
  PositionArea,
  PositionOptions,
} from './position';
export { UNI_HOST, observeParts, queryItemParts, queryParts } from './parts';
export { isInView, watchLeavingView } from './in-view';
export { createFieldsetDisabled } from './fieldset';
export { createPanel } from './panel';
export type { Panel, PanelOptions } from './panel';
export { createPresence } from './presence';
export type { Presence, PresenceOptions } from './presence';
export { isRestoringFocus, restoreFocus } from './restore-focus';
export { keepFocus } from './keep-focus';
export { changeOf, sourceOf } from './change';
export { followForm } from './control-form';
export type { FormListeners } from './control-form';
export { onFormReset } from './form-reset';
export type { FormResetOptions } from './form-reset';
export { createItemPress, createPress, isVirtualClick } from './press';
export { createDescription, createTextDescriptions } from './description';
export type {
  Description,
  DescriptionOptions,
  TextDescriptions,
  TextDescriptionsOptions,
} from './description';
export { createBaseStyle } from './base-style';
export { createRepeatPress } from './repeat-press';
export type { RepeatPress, RepeatPressOptions } from './repeat-press';
export { createAutoResize } from './auto-resize';
export type { AutoResizeOptions } from './auto-resize';
export { createPending } from './pending';
export type { Pending, PendingOptions } from './pending';
export { createStickToBottom } from './stick-to-bottom';
export type { StickToBottom, StickToBottomOptions } from './stick-to-bottom';
export { createFileDrop, readPastedFiles } from './file-drop';
export type {
  FileDrop,
  FileDropDetails,
  FileDropOptions,
  FileDropScope,
} from './file-drop';
export { createDrag } from './drag';
export type { Drag, DragDetail, DragEndCause, DragOptions } from './drag';
export { cellRangeMessage, createCellRange } from './cell-range';
export type {
  CellRangeContext,
  CellRangeOptions,
  CellRangeSelection,
  CellRangeValue,
} from './cell-range';
export { createAutoScroll, scrolledAround } from './auto-scroll';
export type {
  AutoScroll,
  AutoScrolled,
  AutoScrollInset,
  AutoScrollOptions,
  AutoScrollSettings,
} from './auto-scroll';
export { bindDragPreview } from './drag-preview';
export { createArea } from './area';
export type {
  Area,
  AreaAxis,
  AreaAxisName,
  AreaOptions,
  AreaValue,
} from './area';
export type { DragPreview } from './drag-preview';
export { createReorder, reorderMessage } from './reorder';
export { createTransfer, transferMessage } from './transfer';
export type {
  Transfer,
  TransferContext,
  TransferLists,
  TransferMessage,
  TransferMove,
  TransferOptions,
} from './transfer';
export { createTreeReorder, treeReorderMessage } from './tree-reorder';
export type {
  TreeReorder,
  TreeReorderContext,
  TreeReorderMessage,
  TreeReorderMove,
  TreeReorderOptions,
} from './tree-reorder';
export { createMove, moveMessage } from './move';
export type {
  Move,
  MoveBounds,
  MoveContext,
  MoveDraft,
  MoveMessage,
  MoveOptions,
  MovePoint,
  SnapGuide,
} from './move';
export {
  createResize,
  resizeBox,
  resizeCursors,
  resizeMessage,
} from './resize';
export type {
  Resize,
  ResizeBounds,
  ResizeBox,
  ResizeContext,
  ResizeDraft,
  ResizeHandle,
  ResizeLimits,
  ResizeMessage,
  ResizeOptions,
  ResizeSize,
} from './resize';
export { createSpans, spansMessage } from './spans';
export type {
  SpanAction,
  SpanChange,
  SpanEdge,
  Spans,
  SpansContext,
  SpansDraft,
  SpansMessage,
  SpansOptions,
} from './spans';
export { createViewport, viewportMessage } from './canvas';
export type {
  CanvasPoint,
  CanvasRect,
  CanvasView,
  Viewport,
  ViewportContext,
  ViewportOptions,
  ViewportPadding,
} from './canvas';
export { connectMessage, createConnect } from './connect';
export type {
  Connect,
  ConnectContext,
  ConnectDraft,
  ConnectMessage,
  ConnectOptions,
  ConnectRole,
} from './connect';
export type {
  Reorder,
  ReorderAxis,
  ReorderContext,
  ReorderMessage,
  ReorderOptions,
} from './reorder';
export { createSwipeActions } from './swipe-actions';
export type {
  SwipeActions,
  SwipeActionsContext,
  SwipeActionsOptions,
  SwipeDraft,
  SwipeOpen,
  SwipeSide,
  SwipeSpring,
} from './swipe-actions';
export { createInlineEdit } from './inline-edit';
export type {
  InlineEdit,
  InlineEditDetails,
  InlineEditOptions,
  InlineEditReason,
} from './inline-edit';
export { createInputHistory } from './input-history';
export type {
  InputHistory,
  InputHistoryDirection,
  InputHistoryOptions,
} from './input-history';
export { createPreview } from './preview';
export type {
  Preview,
  PreviewContext,
  PreviewOptions,
  PreviewPointerType,
} from './preview';
export { createLasso } from './lasso';
export type { Lasso, LassoContext, LassoOptions, LassoRect } from './lasso';
export { createFocusRecovery } from './focus-recovery';
export type {
  FocusRecovery,
  FocusRecoveryOptions,
  LostFocus,
} from './focus-recovery';
export { isRtl, localeOf, watchLanguage } from './locale';
export { createRovingFocus, PENDING_MS } from './roving-focus';
export type {
  RovingFocus,
  RovingFocusOptions,
  RovingLayout,
  RovingSpan,
} from './roving-focus';
export { spatialMove } from './spatial';
export type { SpatialMoveOptions } from './spatial';
export { createSafeArea } from './safe-area';
export type { SafeArea, SafeAreaOptions, SafeAreaPoint } from './safe-area';
export { createScrollLock, lockScroll } from './scroll-lock';
export { bindScrollPicker } from './scroll-picker';
export type {
  ScrollPickerOptions,
  ScrollPickerSelectDetails,
} from './scroll-picker';
export type { ScrollLockOptions } from './scroll-lock';
export type {
  ItemLongPressOptions,
  ItemPress,
  ItemPressOptions,
  LongPressOptions,
  PointerType,
  Press,
  PressEvent,
  PressOptions,
} from './press';
export {
  supportsAnchorPositioning,
  supportsFieldSizing,
  supportsHiddenUntilFound,
  supportsPointerLock,
  supportsPopover,
} from './support';
export { isTruncated } from './truncation';
export { avoidKeyboard, isSmallTouchScreen, trackViewport } from './viewport';
export type { TrackViewportOptions, ViewportState } from './viewport';
export { inputHints } from './input-hints';
export type {
  EnterKeyHint,
  InputHintKind,
  InputHintOptions,
  InputHints,
} from './input-hints';
export {
  elementEffect,
  followItems,
  mergeHandlers,
  mergePartProps,
  partEffect,
  partElement,
} from './types';
export type {
  DomHandlers,
  DomItemHandlers,
  DomItemPartProps,
  DomKeyedPartProps,
  DomPartProps,
  InteractionContext,
  ItemInteractionContext,
} from './types';
export type {
  VirtualAlign,
  VirtualRowRange,
  VirtualRows,
  VirtualRowsOptions,
  Virtualizer,
} from './virtual';
export { createVirtualizer } from './virtualizer';
export type {
  VirtualItemSize,
  VirtualScrollOptions,
  VirtualStyle,
  VirtualizerContext,
  VirtualizerHandle,
  VirtualizerOptions,
} from './virtualizer';
