import { DEFAULT_LABEL_FONT_SIZE_PX } from '../viewport/rendering/labels/labelSystem';
import { DEFAULT_REACTION_SIZE } from '../viewport/rendering/primitives/reactionStyle';
import { DEFAULT_SUPPORT_SIZE } from '../viewport/rendering/primitives/supportStyle';
import { NODE_LABEL_CHANNEL } from '../scene/NodeLabels';
import { REACTION_LABEL_CHANNEL } from '../scene/ReactionLabels';
import type { Scene } from '../scene/Scene';

class DisplaySettings {
  nodeLabelsVisible = $state(true);
  nodeLabelSize = $state(DEFAULT_LABEL_FONT_SIZE_PX);
  reactionsVisible = $state(true);
  reactionSize = $state(DEFAULT_REACTION_SIZE);
  reactionLabelSize = $state(DEFAULT_LABEL_FONT_SIZE_PX);
  supportSize = $state(DEFAULT_SUPPORT_SIZE);

  apply(scene: Scene | null): void {
    if (!scene) return;
    scene.setSupportSize(this.supportSize);
    scene.setLabelSize(this.nodeLabelSize, NODE_LABEL_CHANNEL);
    scene.setChannelVisible(NODE_LABEL_CHANNEL, this.nodeLabelsVisible);
    scene.setReactionSize(this.reactionSize);
    scene.setReactionsVisible(this.reactionsVisible);
    scene.setLabelSize(this.reactionLabelSize, REACTION_LABEL_CHANNEL);
  }
}

export const displaySettings = new DisplaySettings();
