// Renders Starlight's :::note / :::tip callouts as <div role="note"> instead of <aside>.
// Main-content extractors (Readability and the fetch tools built on it) drop every <aside>, and these callouts hold
// chapter prerequisites, key points and dated test-run results. Starlight's aside styles select the
// .starlight-aside classes, not the element, so the callouts look the same.
// Astro 7 renders Markdown with Sätteri, so this is a Sätteri hast plugin, registered after Starlight's asides
// plugin (which runs on the mdast) has turned the directives into <aside> elements.

const asideNotes = {
	name: 'aside-notes',
	element: {
		filter: ['aside'],
		visit(node, ctx) {
			const className = node.properties?.className ?? node.properties?.class ?? [];
			const classes = Array.isArray(className) ? className : String(className).split(/\s+/);
			if (!classes.includes('starlight-aside')) return;
			ctx.setField(node, 'tagName', 'div');
			ctx.setProperty(node, 'role', 'note');
		},
	},
};

/** Astro integration that adds the plugin to the configured Sätteri Markdown processor. */
export function asideNotesIntegration() {
	return {
		name: 'aside-notes',
		hooks: {
			'astro:config:setup': ({ config, logger }) => {
				const hastPlugins = config.markdown?.processor?.options?.hastPlugins;
				if (Array.isArray(hastPlugins)) hastPlugins.push(asideNotes);
				else logger.warn('No Sätteri Markdown processor: callouts stay <aside> elements.');
			},
		},
	};
}
